// The only door opened to other devices, closed until the player opens it.
// It relays the game's pages to friends who have the invitation link. The database
// and the player's own session are never reachable from here.
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import { isIPv4 } from "node:net";
import { createServer as createSecureServer, request as httpsRequest } from "node:https";
import { networkInterfaces } from "node:os";
import { join } from "node:path";
import { fingerprintOf, loadCertificate } from "./certificate.mjs";
import { connectRelay, RELAY_URL } from "./relay.mjs";
import { addressKind, findPublicAddress, openRouterPort } from "./router.mjs";

const PREFERRED_PORT = 47600;
const PREFERRED_INTERNET_PORT = 47601;
// Limits of the Internet door, where anyone may knock.
const MAX_CONNECTIONS = 120;
const MAX_CONNECTIONS_PER_ADDRESS = 40;
const MAX_RELAY_BYTES = 1024 * 1024;
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;
const RELAY_HEADER = "my-heroes-relay";
const INVITE_COOKIE = "my-heroes-invitation";
const COOKIE_SECONDS = 400 * 86400;
const MAX_JOIN_BYTES = 4096;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 5 * 60_000;
// Pictures, sounds and scripts of the game: public files, needed by the invitation page.
const PUBLIC_FILES = /^\/(_next|assets|sounds)\/|^\/(favicon\.ico|icon\.png|apple-icon\.png|logo_nthstudio\.png)$/;

const newRelayKey = () => randomBytes(32).toString("base64url");
const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
const normalizeCode = (code) => String(code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const digest = (text) => createHash("sha256").update(text).digest("hex");
const same = (a, b) => timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));

/** Addresses where friends can reach this PC, the most useful first. */
export function friendAddresses(interfaces = networkInterfaces()) {
  const rank = { local: 0, remote: 1, other: 2 };
  return Object.entries(interfaces).flatMap(([name, entries]) => entries
    .filter(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."))
    .map(({ address }) => {
      const [first, second] = address.split(".").map(Number);
      const isPrivate = first === 10 || (first === 172 && second >= 16 && second < 32) || (first === 192 && second === 168);
      const isTailscale = first === 100 && second >= 64 && second < 128;
      const isVirtual = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Docker|Loopback/i.test(name);
      return { address, name, kind: isTailscale ? "remote" : isPrivate && !isVirtual ? "local" : "other" };
    }))
    .sort((a, b) => rank[a.kind] - rank[b.kind]);
}

/** Session cookies are named after the address, which differs for each side. */
const cookieNameFor = (host) => `sb-${host.split(":")[0].split(".")[0]}-auth-token`;
const SERVER_COOKIE = cookieNameFor("127.0.0.1");

function cookiesToServer(header, host) {
  const own = cookieNameFor(host);
  return (header ?? "").split(";").map((part) => part.trim()).filter((part) => part && !part.startsWith(`${INVITE_COOKIE}=`))
    .flatMap((part) => {
      if (part.startsWith(own)) return [SERVER_COOKIE + part.slice(own.length)];
      return part.startsWith(SERVER_COOKIE) ? [] : [part];
    }).join("; ");
}

function readCookie(request, name) {
  const part = (request.headers.cookie ?? "").split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith(`${name}=`));
  return part?.slice(name.length + 1) ?? "";
}

/** Refuses disguised paths, then allows only what a player's page needs. */
function isAllowedPath(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  if (/%|\\|\/\/|\/\.{1,2}(\/|$)/.test(decoded) || /%2f/i.test(pathname)) return false;
  const path = decoded.toLowerCase();
  if (path.startsWith("/api/supabase")) return /^\/api\/supabase\/(auth|rest)\/v1\//.test(path) && !path.startsWith("/api/supabase/auth/v1/admin");
  return !path.startsWith("/api/admin");
}

async function readJoinRequest(request) {
  let text = "";
  for await (const chunk of request) {
    text += chunk;
    if (text.length > MAX_JOIN_BYTES) return {};
  }
  try {
    return Object(JSON.parse(text));
  } catch {
    return {};
  }
}

/**
 * @param {{ dataDir: string, appPort: number, sessionUrl: string,
 *   joinAsFriend: (name: string, secret: string) => Promise<{ error: string } | { session: object }>,
 *   sessionCookies: (cookieHeader: string | undefined, session: object, name: string) => string[],
 *   onChange?: (open: boolean) => void,
 *   network?: { openRouterPort: typeof openRouterPort, findPublicAddress: typeof findPublicAddress, relayUrl?: string, lostAfterMs?: number } }} options
 */
export async function createFriends({ dataDir, appPort, sessionUrl, joinAsFriend, sessionCookies, onChange, network = { openRouterPort, findPublicAddress, relayUrl: RELAY_URL } }) {
  const file = join(dataDir, "friends.json");
  const saved = await readFile(file, "utf8").then(JSON.parse).catch(() => ({}));
  const settings = { enabled: Boolean(saved.enabled), code: saved.code || newCode(), relayKey: saved.relayKey || newRelayKey(), port: Number(saved.port) || PREFERRED_PORT };
  // Never reopened by itself at the next start: going online is the player's choice each time.
  let internet = null;
  let relay = null;
  let relayOpening = null;
  const failures = new Map();
  let server = null;
  let queue = Promise.resolve();

  async function save() {
    await writeFile(`${file}.tmp`, JSON.stringify(settings), { mode: 0o600 });
    await rename(`${file}.tmp`, file);
  }

  // Friends who come through the gateway: it only lets in those who have the link.
  const isSecure = (request) => (request.relay ? request.relay.secure : Boolean(request.socket.encrypted));
  const addressOf = (request) => request.relay?.address ?? request.socket.remoteAddress ?? "";
  const invitationHome = (request) => (request.relay ? "/invitation/passerelle" : "/invitation");
  const isInvited = (request) => Boolean(request.relay) || same(readCookie(request, INVITE_COOKIE), digest(settings.code));

  function tooManyFailures(address) {
    const entry = failures.get(address);
    if (entry && entry.until < Date.now()) failures.delete(address);
    return (failures.get(address)?.count ?? 0) >= MAX_FAILURES;
  }

  function countFailure(address) {
    const count = (failures.get(address)?.count ?? 0) + 1;
    failures.set(address, { count, until: Date.now() + FAILURE_WINDOW_MS });
  }

  async function answerJoin(request, response, send) {
    const { host, origin } = request.headers;
    const secure = isSecure(request);
    if (origin !== `${secure ? "https" : "http"}://${host}` || !request.headers["content-type"]?.startsWith("application/json")) return send(403, { error: "forbidden" });
    const address = addressOf(request);
    if (tooManyFailures(address)) return send(429, { error: "too_many" });
    const { code, name, secret } = await readJoinRequest(request);
    if (!isInvited(request) && !same(normalizeCode(code), settings.code)) {
      countFailure(address);
      return send(403, { error: "code" });
    }
    const result = await joinAsFriend(name, secret);
    if (result.error) {
      if (result.error === "taken") countFailure(address);
      return send(400, { error: result.error });
    }
    return send(200, { success: true }, {
      "set-cookie": [
        `${INVITE_COOKIE}=${digest(settings.code)}; Path=/; Max-Age=${COOKIE_SECONDS}; HttpOnly; SameSite=Lax`,
        ...sessionCookies(request.headers.cookie, result.session, cookieNameFor(host)),
      ].map((cookie) => (secure ? `${cookie}; Secure` : cookie)),
    });
  }

  /** Read whole before it is passed on: piping a long encrypted request can freeze Node (seen with 24.24 on Windows). */
  async function readRelayBody(request) {
    if (Number(request.headers["content-length"]) > MAX_RELAY_BYTES) return null;
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_RELAY_BYTES) return null;
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function forward(request, response, path) {
    const { socket } = request;
    const body = socket.encrypted ? await readRelayBody(request).catch(() => null) : undefined;
    if (body === null) return socket.destroy();
    const { host } = request.headers;
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !name.startsWith("x-forwarded-") && name !== RELAY_HEADER));
    headers.cookie = cookiesToServer(request.headers.cookie, host);
    if (!headers.cookie) delete headers.cookie;
    if (isSecure(request)) headers["x-forwarded-proto"] = "https";
    const upstream = httpRequest({ host: "127.0.0.1", port: appPort, path, method: request.method, headers }, (reply) => {
      const replyHeaders = { ...reply.headers };
      if (replyHeaders["set-cookie"]) {
        replyHeaders["set-cookie"] = replyHeaders["set-cookie"].map((cookie) => (
          cookie.startsWith(SERVER_COOKIE) ? cookieNameFor(host) + cookie.slice(SERVER_COOKIE.length) : cookie
        ));
      }
      if (replyHeaders.location?.startsWith(sessionUrl)) replyHeaders.location = invitationHome(request);
      response.writeHead(reply.statusCode ?? 502, replyHeaders);
      reply.pipe(response);
      reply.on("error", () => response.destroy());
    });
    upstream.on("error", () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502).end();
    });
    response.on("close", () => upstream.destroy());
    if (body) upstream.end(body);
    else request.pipe(upstream);
  }

  async function handle(request, response) {
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
      response.end(JSON.stringify(body));
    };
    const redirect = (location) => response.writeHead(302, { location, "cache-control": "no-store" }).end();
    // A web page elsewhere could point its own name at this PC: only plain addresses are served.
    if (!request.relay && !isIPv4((request.headers.host ?? "").replace(/:\d+$/, ""))) return send(403, { error: "forbidden" });
    const { pathname, search } = new URL(request.url ?? "/", "http://127.0.0.1");
    if (!isAllowedPath(pathname)) return send(404, { error: "not_found" });
    if (pathname === "/invitation/join") return request.method === "POST" ? answerJoin(request, response, send) : redirect(invitationHome(request));
    const reads = request.method === "GET" || request.method === "HEAD";
    if (reads && PUBLIC_FILES.test(pathname)) return forward(request, response, pathname + search);
    const invited = isInvited(request);
    if (reads && /^\/invitation(\/|$)/.test(pathname)) {
      // The link also brings back a friend who has already joined.
      const known = invited && (request.headers.cookie ?? "").includes(`${cookieNameFor(request.headers.host)}`);
      return known && pathname !== "/invitation" ? redirect("/dashboard") : forward(request, response, pathname + search);
    }
    if (reads && (pathname === "/" || /^\/auth(\/|$)/.test(pathname))) return redirect(invitationHome(request));
    if (!invited) return pathname.startsWith("/api/") || !reads ? send(403, { error: "invitation" }) : redirect("/invitation");
    return forward(request, response, pathname + search);
  }

  /** From the Internet, only the link opens anything: a stranger is hung up on, whatever they ask. */
  async function handleInternet(request, response) {
    if (isInvited(request)) return handle(request, response);
    const address = request.socket.remoteAddress ?? "";
    const code = /^\/invitation\/([^/?]+)$/.exec(request.url ?? "")?.[1];
    if (request.method !== "GET" || !code || tooManyFailures(address)) return request.socket.destroy();
    if (!same(normalizeCode(code), settings.code)) {
      countFailure(address);
      return request.socket.destroy();
    }
    response.setHeader("set-cookie", `${INVITE_COOKIE}=${digest(settings.code)}; Path=/; Max-Age=${COOKIE_SECONDS}; HttpOnly; Secure; SameSite=Lax`);
    return response.writeHead(302, { location: request.url, "cache-control": "no-store" }).end();
  }

  async function listenInternet({ key, cert }) {
    for (const port of [PREFERRED_INTERNET_PORT, 0]) {
      const door = createSecureServer({ key, cert, minVersion: "TLSv1.3", handshakeTimeout: 10_000, headersTimeout: 10_000, requestTimeout: 30_000, connectionsCheckingInterval: 2000 }, (request, response) => {
        handleInternet(request, response).catch((error) => {
          console.error("[internet]", error);
          response.destroy();
        });
      });
      door.keepAliveTimeout = 65_000;
      door.maxConnections = MAX_CONNECTIONS;
      const perAddress = new Map();
      // Decided before the encryption takes the socket over: it could not be closed after.
      const [encrypt] = door.listeners("connection");
      door.removeListener("connection", encrypt);
      door.on("connection", (socket) => {
        const address = socket.remoteAddress ?? "";
        const count = perAddress.get(address) ?? 0;
        if (count >= MAX_CONNECTIONS_PER_ADDRESS) return socket.destroy();
        perAddress.set(address, count + 1);
        socket.once("close", () => {
          if (perAddress.get(address) > 1) perAddress.set(address, perAddress.get(address) - 1);
          else perAddress.delete(address);
        });
        encrypt.call(door, socket);
      });
      door.on("tlsClientError", (_error, socket) => socket.destroy());
      door.on("clientError", (_error, socket) => socket.destroy());
      try {
        door.listen(port, "0.0.0.0");
        await once(door, "listening");
      } catch (error) {
        if (port) continue;
        throw error;
      }
      door.on("error", (error) => console.error("[internet]", error));
      return door;
    }
  }

  /** Comes back in through the front door, which many routers allow. */
  const reachesItself = (address, port, fingerprint) => new Promise((done) => {
    const probe = httpsRequest({ host: address, port, path: `/invitation/${settings.code}`, rejectUnauthorized: false, timeout: 4000, agent: false }, (reply) => {
      const certificate = reply.socket.getPeerCertificate().raw;
      reply.resume();
      done(Boolean(certificate) && fingerprintOf(certificate) === fingerprint);
    });
    probe.on("timeout", () => probe.destroy());
    probe.on("error", () => done(false));
    probe.end();
  });

  /** What the gateway passes on enters here, on this PC only. */
  async function openRelay() {
    const secret = newRelayKey();
    const { host, protocol } = new URL(network.relayUrl);
    const door = createServer((request, response) => {
      if (request.headers[RELAY_HEADER] !== secret) return request.socket.destroy();
      request.relay = { address: String(request.headers["x-forwarded-for"] ?? ""), secure: protocol === "https:" };
      handle(request, response).catch((error) => {
        console.error("[relay]", error);
        response.destroy();
      });
    });
    door.keepAliveTimeout = 65_000;
    door.listen(0, "127.0.0.1");
    await once(door, "listening");
    const closeDoor = () => new Promise((done) => {
      door.close(done);
      door.closeAllConnections();
    });
    const answer = ({ method, path, headers, address, body }) => new Promise((done, fail) => {
      if (typeof path !== "string" || !path.startsWith("/")) return fail(new Error("bad request"));
      const content = Buffer.from(body ?? "", "base64");
      const request = httpRequest({
        host: "127.0.0.1", port: door.address()?.port, method, path, timeout: 30_000,
        headers: { ...headers, host, [RELAY_HEADER]: secret, "x-forwarded-for": address, "content-length": content.length },
      }, async (reply) => {
        try {
          const chunks = [];
          for await (const chunk of reply) chunks.push(chunk);
          done({ status: reply.statusCode, headers: reply.headers, body: Buffer.concat(chunks) });
        } catch (error) {
          fail(error);
        }
      });
      request.on("timeout", () => request.destroy(new Error("the game did not answer")));
      request.on("error", fail);
      request.end(content);
    });
    try {
      const relay = await connectRelay({
        url: network.relayUrl, key: settings.relayKey, answer, lostAfterMs: network.lostAfterMs,
        // The game must go on without the gateway: friends get the direct link instead.
        onLost: () => void change(async () => { if (relay) await openDirect(); }).catch((error) => console.error("[internet]", error)),
      });
      return { ...relay, close: async () => { await relay.close(); await closeDoor(); } };
    } catch (error) {
      await closeDoor();
      throw error;
    }
  }

  /** Through the gateway if it answers, otherwise straight to this PC. */
  async function openInternet() {
    if (relay || relayOpening || internet) return;
    if (!network.relayUrl) return openDirect();
    // The player already sees the waiting room meanwhile.
    const opening = openRelay().catch((error) => {
      console.error("[relay]", error.message);
      return null;
    });
    relayOpening = opening;
    void opening.then((opened) => change(async () => {
      if (relayOpening !== opening) return opened?.close();
      relayOpening = null;
      relay = opened;
      if (!opened) await openDirect();
    })).catch((error) => console.error("[internet]", error));
  }

  async function closeRelay() {
    relayOpening = null;
    const closing = relay;
    relay = null;
    await closing?.close();
  }

  async function openDirect() {
    if (internet) return;
    const certificate = await loadCertificate(dataDir);
    const door = await listenInternet(certificate);
    const { port } = door.address();
    const current = { door, port, fingerprint: certificate.fingerprint, status: "opening", address: null, checked: false, reason: null, router: null, ready: null };
    internet = current;
    const local = friendAddresses().filter(({ kind }) => kind === "local").map(({ address }) => address);
    current.localAddress = local[0] ?? null;
    // The player already sees the waiting room while the router answers.
    current.ready = (async () => {
      const router = await network.openRouterPort(port, local).catch((error) => {
        console.error("[router]", error);
        return { error: "no_router" };
      });
      if (router.error) current.reason = router.error;
      else Object.assign(current, { router, port: router.port, localAddress: router.localAddress });
      const kind = addressKind(router.address);
      current.address = kind === "public" ? router.address : await network.findPublicAddress();
      if (!current.address) current.reason = "no_address";
      else {
        current.checked = await reachesItself(current.address, current.port, current.fingerprint);
        if (kind === "shared") current.reason = "shared";
        // Another box stands before this router: it may well stop friends.
        else if (!current.reason && kind !== "public") current.reason = "second_router";
        if (current.checked) current.reason = null;
      }
      current.status = "open";
    })().catch((error) => {
      console.error("[internet]", error);
      Object.assign(current, { status: "open", reason: "no_address" });
    });
  }

  async function closeInternet() {
    await closeRelay();
    if (!internet) return;
    const closing = internet;
    internet = null;
    closing.door.closeAllConnections();
    await new Promise((done) => closing.door.close(done));
    await closing.ready;
    await closing.router?.close().catch((error) => console.error("[router]", error.message));
  }

  function internetState() {
    const relayState = relay ? { relayLink: relay.link, relayLost: relay.isLost() } : { relayLink: null, relayLost: false };
    if (!internet) return { status: relayOpening ? "opening" : relay ? "open" : "closed", direct: false, reason: null, link: null, port: 0, localAddress: null, ...relayState };
    return {
      status: internet.status, direct: true, checked: internet.checked, reason: internet.reason, port: internet.door.address()?.port ?? internet.port, localAddress: internet.localAddress,
      // Not a web address: a browser would only show a warning about the certificate.
      link: internet.address ? `myheroes://${internet.address}:${internet.port}/${settings.code}/${internet.fingerprint}` : null,
      ...relayState,
    };
  }

  async function open() {
    if (server) return;
    for (const port of [settings.port, 0]) {
      const candidate = createServer((request, response) => {
        handle(request, response).catch((error) => {
          console.error("[friends]", error);
          if (response.headersSent) response.destroy();
          else response.writeHead(500).end();
        });
      });
      candidate.keepAliveTimeout = 65_000;
      try {
        candidate.listen(port, "0.0.0.0");
        await once(candidate, "listening");
      } catch (error) {
        // Taken by another program or reserved by Windows: any free port will do.
        if (port) continue;
        throw error;
      }
      candidate.on("error", (error) => console.error("[friends]", error));
      server = candidate;
      settings.port = candidate.address().port;
      onChange?.(true);
      return;
    }
  }

  async function close() {
    await closeInternet();
    if (!server) return;
    const closing = server;
    server = null;
    closing.closeAllConnections();
    await new Promise((done) => closing.close(done));
    onChange?.(false);
  }

  const state = () => ({
    open: Boolean(server),
    internet: internetState(),
    links: server
      ? friendAddresses().map(({ address, name, kind }) => ({ kind, name, url: `http://${address}:${settings.port}/invitation/${settings.code}` }))
      : [],
  });
  // One change at a time, whatever the player clicks.
  const change = (action) => {
    queue = queue.catch(() => {}).then(async () => {
      await action();
      await save();
      return state();
    });
    return queue;
  };

  if (settings.enabled) await open().catch((error) => console.error("[friends]", error));
  await save();
  return {
    state,
    setOpen: (enabled) => change(async () => {
      await (enabled ? open() : close());
      settings.enabled = enabled;
    }),
    openInternet: () => change(async () => {
      await open();
      settings.enabled = true;
      await openInternet();
    }),
    /** The link that needs My Heroes on the other side, when the player prefers it. */
    openDirect: () => change(openDirect),
    closeInternet: () => change(closeInternet),
    /** A new link: devices that used the previous one must be invited again. */
    renew: () => change(async () => {
      settings.code = newCode();
      settings.relayKey = newRelayKey();
      if (relay || relayOpening) {
        await closeRelay();
        await openInternet();
      }
      server?.closeAllConnections();
      internet?.door.closeAllConnections();
    }),
    close,
  };
}
