// The only door opened to other devices, closed until the player opens it.
// It relays the game's pages to friends who have the invitation link. The database
// and the player's own session are never reachable from here.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { once } from "node:events";
import { readFile, rename, writeFile } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import { isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { join } from "node:path";

const PREFERRED_PORT = 47600;
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 10;
const INVITE_COOKIE = "my-heroes-invitation";
const COOKIE_SECONDS = 400 * 86400;
const MAX_JOIN_BYTES = 4096;
const MAX_FAILURES = 10;
const FAILURE_WINDOW_MS = 5 * 60_000;
// Pictures, sounds and scripts of the game: public files, needed by the invitation page.
const PUBLIC_FILES = /^\/(_next|assets|sounds)\/|^\/(favicon\.ico|icon\.png|apple-icon\.png|logo_nthstudio\.png)$/;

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
 *   onChange?: (open: boolean) => void }} options
 */
export async function createFriends({ dataDir, appPort, sessionUrl, joinAsFriend, sessionCookies, onChange }) {
  const file = join(dataDir, "friends.json");
  const saved = await readFile(file, "utf8").then(JSON.parse).catch(() => ({}));
  const settings = { enabled: Boolean(saved.enabled), code: saved.code || newCode(), port: Number(saved.port) || PREFERRED_PORT };
  const failures = new Map();
  let server = null;
  let queue = Promise.resolve();

  async function save() {
    await writeFile(`${file}.tmp`, JSON.stringify(settings), { mode: 0o600 });
    await rename(`${file}.tmp`, file);
  }

  const isInvited = (request) => same(readCookie(request, INVITE_COOKIE), digest(settings.code));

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
    if (origin !== `http://${host}` || !request.headers["content-type"]?.startsWith("application/json")) return send(403, { error: "forbidden" });
    const address = request.socket.remoteAddress ?? "";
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
      ],
    });
  }

  function relay(request, response, path) {
    const { host } = request.headers;
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !name.startsWith("x-forwarded-")));
    headers.cookie = cookiesToServer(request.headers.cookie, host);
    if (!headers.cookie) delete headers.cookie;
    const upstream = httpRequest({ host: "127.0.0.1", port: appPort, path, method: request.method, headers }, (reply) => {
      const replyHeaders = { ...reply.headers };
      if (replyHeaders["set-cookie"]) {
        replyHeaders["set-cookie"] = replyHeaders["set-cookie"].map((cookie) => (
          cookie.startsWith(SERVER_COOKIE) ? cookieNameFor(host) + cookie.slice(SERVER_COOKIE.length) : cookie
        ));
      }
      if (replyHeaders.location?.startsWith(sessionUrl)) replyHeaders.location = "/invitation";
      response.writeHead(reply.statusCode ?? 502, replyHeaders);
      reply.pipe(response);
      reply.on("error", () => response.destroy());
    });
    upstream.on("error", () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502).end();
    });
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  }

  async function handle(request, response) {
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
      response.end(JSON.stringify(body));
    };
    const redirect = (location) => response.writeHead(302, { location, "cache-control": "no-store" }).end();
    // A web page elsewhere could point its own name at this PC: only plain addresses are served.
    if (!isIPv4((request.headers.host ?? "").replace(/:\d+$/, ""))) return send(403, { error: "forbidden" });
    const { pathname, search } = new URL(request.url ?? "/", "http://127.0.0.1");
    if (!isAllowedPath(pathname)) return send(404, { error: "not_found" });
    if (pathname === "/invitation/join") return request.method === "POST" ? answerJoin(request, response, send) : redirect("/invitation");
    const reads = request.method === "GET" || request.method === "HEAD";
    if (reads && PUBLIC_FILES.test(pathname)) return relay(request, response, pathname + search);
    const invited = isInvited(request);
    if (reads && /^\/invitation(\/|$)/.test(pathname)) {
      // The link also brings back a friend who has already joined.
      const known = invited && (request.headers.cookie ?? "").includes(`${cookieNameFor(request.headers.host)}`);
      return known && pathname !== "/invitation" ? redirect("/dashboard") : relay(request, response, pathname + search);
    }
    if (reads && (pathname === "/" || /^\/auth(\/|$)/.test(pathname))) return redirect("/invitation");
    if (!invited) return pathname.startsWith("/api/") || !reads ? send(403, { error: "invitation" }) : redirect("/invitation");
    return relay(request, response, pathname + search);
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
    if (!server) return;
    const closing = server;
    server = null;
    closing.closeAllConnections();
    await new Promise((done) => closing.close(done));
    onChange?.(false);
  }

  const state = () => ({
    open: Boolean(server),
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
    /** A new link: devices that used the previous one must be invited again. */
    renew: () => change(async () => {
      settings.code = newCode();
      server?.closeAllConnections();
    }),
    close,
  };
}
