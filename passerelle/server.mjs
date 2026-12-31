// The gateway at myheroes.nthstudio.eu. Players' PCs call it, so no router has to be
// opened, and their friends play in a browser. It keeps no account, game or file: it
// serves the public site, and passes the rest on to the PC that hosts the game.
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { join, normalize, sep } from "node:path";

const ROOM_COOKIE = "my-heroes-room";
const ROOM = /^[a-z2-7]{16}$/;
const KEY = /^Bearer ([\w-]{43})$/;
const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
const HOP_HEADERS = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade", "te", "trailer", "host", "content-length", "expect", "forwarded"]);
// A host decides what its friends see, but not what their browsers keep doing afterwards.
const HOST_ONLY_HEADERS = new Set(["clear-site-data", "service-worker-allowed", "strict-transport-security", "content-security-policy", "alt-svc", "refresh", "report-to", "nel", "x-robots-tag"]);
const SITE_PAGES = /^\/($|guide(\/|$)|robots\.txt$|sitemap\.xml$|favicon\.ico$|icon\.png$|apple-icon\.png$)/;
const FILES = /^\/(_next\/static|assets|sounds)\/|^\/[\w-]+\.(png|webp|ico|svg)$/;

export const DEFAULT_LIMITS = {
  rooms: 100, roomsPerAddress: 3, waitMs: 25_000, answerMs: 30_000, offlineMs: 45_000, waitingPerRoom: 12, requestsPerRoom: 64,
  requestBytes: 1024 * 1024, answerBytes: 32 * 1024 * 1024,
  // Per hour. A whole evening of play stays far below.
  roomBytes: 2 * 1024 ** 3, totalBytes: 20 * 1024 ** 3,
  // Requests of one visitor: how many at once, then per second.
  burst: 600, perSecond: 40,
};

/** The key stays on the host's PC; friends only get the room it opens. */
export function roomOf(key) {
  const hash = createHash("sha256").update(key).digest();
  return Array.from(hash.subarray(0, 16), (byte) => LETTERS[byte & 31]).join("");
}

function page(title, text) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>My Heroes</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0904;color:#fde9c0;font:18px/1.6 sans-serif;text-align:center}main{max-width:34rem;padding:2rem}h1{color:#fbbf24}a{color:#fbbf24}</style></head>
<body><main><h1>${title}</h1><p>${text}</p><p><a href="">Réessayer</a> · <a href="/">Découvrir My Heroes</a></p></main></body></html>`;
}

async function readBody(request, limit) {
  if (Number(request.headers["content-length"]) > limit) return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const cookieOf = (request, name) => (request.headers.cookie ?? "").split(";").map((part) => part.trim())
  .find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";

/**
 * @param {{ sitePort: number, siteDir: string, proxies?: number, limits?: Partial<typeof DEFAULT_LIMITS> }} options
 *   `proxies`: how many trusted proxies stand before the gateway (they add the visitor's address).
 */
export function createPasserelle({ sitePort, siteDir, proxies = 1, limits: chosen = {} }) {
  const limits = { ...DEFAULT_LIMITS, ...chosen };
  const rooms = new Map();
  const visitors = new Map();
  const stats = { bytes: 0, requests: 0 };
  let hour = { until: 0, bytes: 0 };

  function addressOf(request) {
    const chain = (request.headers["x-forwarded-for"] ?? "").split(",").map((part) => part.trim()).filter(Boolean);
    return (proxies > 0 && chain.at(-proxies)) || (request.socket.remoteAddress ?? "");
  }

  function isTooFast(address) {
    const now = Date.now();
    const entry = visitors.get(address) ?? { left: limits.burst, at: now };
    entry.left = Math.min(limits.burst, entry.left + ((now - entry.at) / 1000) * limits.perSecond) - 1;
    entry.at = now;
    visitors.set(address, entry);
    return entry.left < 0;
  }

  function hasBytesLeft(room) {
    const now = Date.now();
    if (hour.until < now) hour = { until: now + 3600_000, bytes: 0 };
    if (room.until < now) Object.assign(room, { until: now + 3600_000, bytes: 0 });
    return hour.bytes < limits.totalBytes && room.bytes < limits.roomBytes;
  }

  function closeRoom(room) {
    rooms.delete(room.id);
    for (const { response } of room.waiting) response.writeHead(204).end();
    for (const pending of room.pending.values()) pending.fail(503);
  }

  const cleaner = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) if (!room.waiting.size && now - room.seen > limits.offlineMs) closeRoom(room);
    for (const [address, { at }] of visitors) if (now - at > 60_000) visitors.delete(address);
  }, 5000);
  cleaner.unref();

  /** Gives waiting requests to the host's waiting calls. */
  function deliver(room) {
    for (const pending of room.queue) {
      const [call] = room.waiting;
      if (!call) return;
      room.waiting.delete(call);
      room.queue.delete(pending);
      clearTimeout(call.timer);
      const body = JSON.stringify(pending.message);
      count(room, body.length);
      call.response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(body);
    }
  }

  function count(room, bytes) {
    room.bytes += bytes;
    hour.bytes += bytes;
    stats.bytes += bytes;
  }

  async function answerHost(request, response, pathname) {
    const send = (status, body) => response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));
    if (pathname === "/passerelle" && request.method === "GET") return send(200, { service: "my-heroes-passerelle", version: 1 });
    const key = KEY.exec(request.headers.authorization ?? "")?.[1];
    if (!key) return send(401, { error: "key" });
    const id = roomOf(key);
    let room = rooms.get(id);
    if (pathname === "/passerelle" && request.method === "DELETE") {
      if (room) closeRoom(room);
      return send(200, { closed: true });
    }
    if (request.method !== "POST") return send(404, { error: "not_found" });
    if (pathname === "/passerelle/attente") {
      if (!room) {
        const address = addressOf(request);
        if (rooms.size >= limits.rooms || [...rooms.values()].filter((other) => other.address === address).length >= limits.roomsPerAddress) return send(503, { error: "full" });
        room = { id, address, seen: 0, waiting: new Set(), queue: new Set(), pending: new Map(), bytes: 0, until: 0 };
        rooms.set(id, room);
      }
      if (room.waiting.size >= limits.waitingPerRoom) return send(429, { error: "too_many" });
      room.seen = Date.now();
      // "first" tells the host at once that friends can come in.
      if (new URL(request.url, "http://x").search === "?first") return send(200, { room: id });
      const call = { response };
      call.timer = setTimeout(() => {
        room.waiting.delete(call);
        room.seen = Date.now();
        response.writeHead(204).end();
      }, limits.waitMs);
      room.waiting.add(call);
      response.on("close", () => {
        clearTimeout(call.timer);
        room.waiting.delete(call);
      });
      return deliver(room);
    }
    const answered = /^\/passerelle\/reponse\/([\w-]{36})$/.exec(pathname)?.[1];
    const pending = answered && room?.pending.get(answered);
    if (!pending) return send(404, { error: "gone" });
    room.seen = Date.now();
    const body = await readBody(request, limits.answerBytes);
    const end = body ? body.indexOf(10) : -1;
    if (end < 0) {
      pending.fail(502);
      return send(400, { error: "answer" });
    }
    count(room, body.length);
    let head;
    try {
      head = JSON.parse(body.subarray(0, end).toString());
    } catch {
      pending.fail(502);
      return send(400, { error: "answer" });
    }
    pending.answer(head, body.subarray(end + 1));
    return send(200, { sent: true });
  }

  const refuse = (response, status, title, text) => response.writeHead(status, {
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex",
  }).end(page(title, text));
  const refuseOffline = (response) => refuse(response, 503, "Cette partie n'est pas ouverte",
    "Votre ami a fermé My Heroes ou perdu sa connexion. Dès qu'il rouvre l'accès par Internet, ce même lien fonctionne de nouveau.");

  async function passToHost(request, response, room, address) {
    if (request.headers["service-worker"]) return response.writeHead(403).end();
    if (!room) return request.url.startsWith("/api/") ? response.writeHead(503, { "content-type": "application/json" }).end('{"error":"host_offline"}') : refuseOffline(response);
    if (room.pending.size >= limits.requestsPerRoom || !hasBytesLeft(room)) return response.writeHead(429, { "retry-after": "5" }).end();
    const body = await readBody(request, limits.requestBytes);
    if (!body) return response.writeHead(413, { connection: "close" }).end();
    const id = randomUUID();
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !HOP_HEADERS.has(name) && !name.startsWith("x-") && !name.startsWith("cf-")));
    const pending = { message: { id, method: request.method, path: request.url, headers, address, body: body.toString("base64") } };
    const finish = () => {
      clearTimeout(timer);
      room.pending.delete(id);
      room.queue.delete(pending);
    };
    const timer = setTimeout(() => pending.fail(504), limits.answerMs);
    pending.fail = (status) => {
      finish();
      if (response.headersSent || response.destroyed) return;
      if (request.headers.accept?.includes("text/html")) refuseOffline(response);
      else response.writeHead(status, { "content-type": "application/json" }).end('{"error":"host_offline"}');
    };
    pending.answer = (head, content) => {
      finish();
      if (response.destroyed) return;
      const status = Number.isInteger(head?.status) && head.status >= 200 && head.status < 600 ? head.status : 502;
      for (const [name, value] of Object.entries(Object(head?.headers))) {
        const lower = name.toLowerCase();
        if (HOP_HEADERS.has(lower) || HOST_ONLY_HEADERS.has(lower)) continue;
        const kept = lower === "set-cookie" ? [value].flat().filter((cookie) => !/;\s*domain=/i.test(cookie) && !String(cookie).startsWith(ROOM_COOKIE)) : value;
        try {
          response.setHeader(name, kept);
        } catch { /* An impossible header is left out. */ }
      }
      response.setHeader("x-robots-tag", "noindex");
      response.setHeader("x-content-type-options", "nosniff");
      response.setHeader("referrer-policy", "same-origin");
      // Pages from a host's PC may only talk to that PC, through here.
      response.setHeader("content-security-policy", "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'");
      if (request.method !== "HEAD" && status !== 204 && status !== 304) response.setHeader("content-length", content.length);
      response.writeHead(status).end(request.method === "HEAD" ? undefined : content);
    };
    response.on("close", finish);
    room.pending.set(id, pending);
    room.queue.add(pending);
    deliver(room);
  }

  function passToSite(request, response) {
    const upstream = httpRequest({ host: "127.0.0.1", port: sitePort, path: request.url, method: request.method, headers: { ...request.headers, cookie: "" } }, (reply) => {
      response.writeHead(reply.statusCode ?? 502, reply.headers);
      reply.pipe(response);
    });
    upstream.on("error", () => (response.headersSent ? response.destroy() : response.writeHead(502).end()));
    response.on("close", () => upstream.destroy());
    upstream.end();
  }

  /** The site's own copy of a public file spares the host's connection. */
  function isOnSite(url) {
    let path = url.pathname === "/_next/image" ? url.searchParams.get("url") ?? "" : url.pathname;
    try {
      path = normalize(decodeURIComponent(path));
    } catch {
      return false;
    }
    if (path.includes("..") || path.includes("\0") || path.includes(":")) return false;
    const next = `${sep}_next${sep}static${sep}`;
    return existsSync(path.startsWith(next) ? join(siteDir, ".next", "static", path.slice(next.length)) : join(siteDir, "public", path));
  }

  async function handle(request, response) {
    stats.requests += 1;
    const url = new URL(request.url ?? "/", "http://passerelle");
    const { pathname } = url;
    if (pathname === "/passerelle" || pathname.startsWith("/passerelle/")) return answerHost(request, response, pathname);
    const address = addressOf(request);
    if (isTooFast(address)) return response.writeHead(429, { "retry-after": "5" }).end();
    const reads = request.method === "GET" || request.method === "HEAD";
    if (pathname.startsWith("/rejoindre/")) {
      const id = pathname.slice("/rejoindre/".length).replace(/\/$/, "").toLowerCase();
      if (!reads || !ROOM.test(id) || !rooms.has(id)) return refuseOffline(response);
      // Each host's pages run at this same address: nothing left by another host may stay.
      const isNew = cookieOf(request, ROOM_COOKIE) !== id;
      const secure = proxies > 0 ? "; Secure" : "";
      const left = isNew ? (request.headers.cookie ?? "").split(";").map((part) => part.split("=")[0].trim()).filter((name) => /^[\w.-]+$/.test(name) && name !== ROOM_COOKIE) : [];
      return response.writeHead(302, {
        location: `/invitation/${id}`, "cache-control": "no-store", "x-robots-tag": "noindex",
        ...(isNew ? { "clear-site-data": '"storage"' } : {}),
        "set-cookie": [...left.map((name) => `${name}=; Path=/; Max-Age=0`), `${ROOM_COOKIE}=${id}; Path=/; Max-Age=${400 * 86400}; SameSite=Lax${secure}`],
      }).end();
    }
    const id = cookieOf(request, ROOM_COOKIE);
    if (reads && (SITE_PAGES.test(pathname) || ((FILES.test(pathname) || pathname === "/_next/image") && (!id || isOnSite(url))))) return passToSite(request, response);
    if (!id) return reads && !pathname.startsWith("/api/") ? response.writeHead(302, { location: "/", "cache-control": "no-store" }).end() : response.writeHead(404).end();
    return passToHost(request, response, rooms.get(id), address);
  }

  const server = createServer((request, response) => {
    handle(request, response).catch((error) => {
      console.error("[passerelle]", error.message);
      if (response.headersSent) response.destroy();
      else response.writeHead(500).end();
    });
  });
  server.keepAliveTimeout = 65_000;
  server.on("close", () => clearInterval(cleaner));
  return Object.assign(server, { stats, rooms });
}
