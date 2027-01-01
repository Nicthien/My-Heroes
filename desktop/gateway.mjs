// Local stand-in for the Supabase API gateway: forwards /rest/v1 to PostgREST
// implements the part of Supabase Auth that the game uses, and adds what only the
// Windows app has: a session opened without a form, save files and invited friends.
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { rm, stat } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createChunks } from "@supabase/ssr";
import { SAVE_EXTENSION, SaveError } from "./saves.mjs";

const ACCESS_TOKEN_SECONDS = 3600;
const REFRESH_REUSE_SECONDS = 60;
const MAX_BODY_BYTES = 1024 * 1024;
const COOKIE_NAME = "sb-127-auth-token";
const COOKIE_SECONDS = 400 * 86400;
export const LOCAL_PLAYER_EMAIL = "joueur@myheroes.local";

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export function signJwt(claims, secret) {
  const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(claims)}`;
  return `${content}.${createHmac("sha256", secret).update(content).digest("base64url")}`;
}

function verifyJwt(token, secret) {
  const [header, payload, signature] = String(token ?? "").split(".");
  if (!signature) return null;
  const expected = createHmac("sha256", secret).update(`${header}.${payload}`).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    if (JSON.parse(Buffer.from(header, "base64url")).alg !== "HS256") return null;
    const claims = JSON.parse(Buffer.from(payload, "base64url"));
    return claims.exp > Date.now() / 1000 ? claims : null;
  } catch {
    return null;
  }
}

class AuthError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toUser(row) {
  const provider = row.is_anonymous ? {} : { provider: "email", providers: ["email"] };
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email ?? "",
    phone: "",
    email_confirmed_at: row.email_confirmed_at,
    last_sign_in_at: row.last_sign_in_at,
    app_metadata: provider,
    user_metadata: row.raw_user_meta_data,
    identities: [],
    is_anonymous: row.is_anonymous,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function createAuth(sql, secret) {
  async function issueSession(user, sessionId = randomUUID(), db = sql) {
    const now = Math.floor(Date.now() / 1000);
    const refreshToken = randomBytes(32).toString("base64url");
    await db`insert into auth.refresh_tokens (token_hash, user_id, session_id)
      values (${hashToken(refreshToken)}, ${user.id}, ${sessionId})`;
    return {
      access_token: signJwt({
        aud: "authenticated", role: "authenticated", sub: user.id, email: user.email ?? "",
        user_metadata: user.raw_user_meta_data, is_anonymous: user.is_anonymous,
        session_id: sessionId, iat: now, exp: now + ACCESS_TOKEN_SECONDS,
      }, secret),
      token_type: "bearer",
      expires_in: ACCESS_TOKEN_SECONDS,
      expires_at: now + ACCESS_TOKEN_SECONDS,
      refresh_token: refreshToken,
      user: toUser(user),
    };
  }

  async function signIn(user) {
    const [updated] = await sql`update auth.users set last_sign_in_at = now() where id = ${user.id} returning *`;
    return issueSession(updated);
  }

  async function refresh(token) {
    return sql.begin(async (tx) => {
      const [current] = await tx`select *, replaced_at < now() - make_interval(secs => ${REFRESH_REUSE_SECONDS}) as expired
        from auth.refresh_tokens where token_hash = ${hashToken(String(token ?? ""))} for update`;
      if (!current || current.expired) throw new AuthError(400, "refresh_token_not_found", "Invalid Refresh Token: Refresh Token Not Found");
      // A page and the server can refresh together, so a replaced token stays valid briefly.
      await tx`update auth.refresh_tokens set replaced_at = coalesce(replaced_at, now()) where token_hash = ${current.token_hash}`;
      await tx`delete from auth.refresh_tokens where session_id = ${current.session_id} and replaced_at < now() - interval '1 day'`;
      const [user] = await tx`select * from auth.users where id = ${current.user_id}`;
      return issueSession(user, current.session_id, tx);
    });
  }

  function checkPassword(password) {
    if (typeof password !== "string" || password.length < 6) {
      throw new AuthError(422, "weak_password", "Password should be at least 6 characters.");
    }
    return password;
  }

  async function saveUser(id, body) {
    const email = body.email === undefined ? null : String(body.email).trim().toLowerCase();
    const password = body.password === undefined ? null : checkPassword(body.password);
    const metadata = body.user_metadata ?? body.data ?? {};
    const confirmed = Boolean(body.email_confirm);
    try {
      const [user] = id
        ? await sql`update auth.users set
            email = coalesce(${email}, email),
            encrypted_password = coalesce(extensions.crypt(${password}, extensions.gen_salt('bf', 10)), encrypted_password),
            raw_user_meta_data = raw_user_meta_data || ${sql.json(metadata)},
            email_confirmed_at = case when ${confirmed} then coalesce(email_confirmed_at, now()) else email_confirmed_at end,
            is_anonymous = is_anonymous and ${email}::text is null,
            updated_at = now()
          where id = ${id} returning *`
        : await sql`insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at)
          values (${email}, extensions.crypt(${password}, extensions.gen_salt('bf', 10)), ${sql.json(metadata)},
            case when ${confirmed} then now() end) returning *`;
      if (!user) throw new AuthError(404, "user_not_found", "User not found");
      return user;
    } catch (error) {
      if (error.code === "23505") throw new AuthError(422, "email_exists", "A user with this email address has already been registered");
      throw error;
    }
  }

  async function currentUser(claims) {
    const [user] = claims?.sub ? await sql`select * from auth.users where id = ${claims.sub}` : [];
    if (!user) throw new AuthError(403, "user_not_found", "User from sub claim in JWT does not exist");
    return user;
  }

  // A permanent account without a password: only this gateway can open it.
  async function openLocalSession() {
    const [user] = await sql`insert into auth.users (email, email_confirmed_at, raw_user_meta_data)
      values (${LOCAL_PLAYER_EMAIL}, now(), '{"name":"Joueur"}')
      on conflict (lower(email)) do update set updated_at = now() returning *`;
    await sql`insert into public.profiles (id, email, name, email_confirmed) values (${user.id}, ${user.email}, 'Joueur', true)
      on conflict (id) do nothing`;
    return signIn(user);
  }

  /** Creates a friend's account, or opens it again with the same name and secret. */
  async function joinAsFriend(rawName, rawSecret) {
    const name = String(rawName ?? "").trim().replace(/\s+/g, " ");
    const secret = String(rawSecret ?? "");
    if (name.length < 2 || name.length > 24 || /\p{C}/u.test(name)) return { error: "name" };
    // bcrypt ignores everything after 72 bytes.
    if (secret.length < 4 || Buffer.byteLength(secret) > 72) return { error: "secret" };
    return sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(lower(${name})))`;
      const known = await tx`select u.*, u.encrypted_password = extensions.crypt(${secret}, u.encrypted_password) as matches
        from public.profiles p join auth.users u on u.id = p.id where lower(p.name) = lower(${name})`;
      let user = known.find((row) => row.matches);
      if (!user && known.length) return { error: "taken" };
      if (!user) {
        const email = `ami-${randomUUID()}@myheroes.local`;
        [user] = await tx`insert into auth.users (email, encrypted_password, raw_user_meta_data, email_confirmed_at)
          values (${email}, extensions.crypt(${secret}, extensions.gen_salt('bf', 10)), ${sql.json({ name })}, now()) returning *`;
        await tx`insert into public.profiles (id, email, name, email_confirmed) values (${user.id}, ${email}, ${name}, true)
          on conflict (id) do update set name = excluded.name, email_confirmed = true`;
      }
      return { session: await issueSession(user, randomUUID(), tx) };
    });
  }

  async function handle({ method, path, query, claims, body }) {
    const route = `${method} ${path}`;
    if (route === "GET /health") return { body: { name: "My Heroes" } };
    if (route === "GET /settings") return { body: { external: { email: true, anonymous_users: true }, disable_signup: true } };

    if (route === "POST /token") {
      if (query.get("grant_type") === "refresh_token") return { body: await refresh(body.refresh_token) };
      const [user] = await sql`select * from auth.users where lower(email) = ${String(body.email ?? "").trim().toLowerCase()}
        and encrypted_password = extensions.crypt(${String(body.password ?? "")}, encrypted_password)`;
      if (!user) throw new AuthError(400, "invalid_credentials", "Invalid login credentials");
      return { body: await signIn(user) };
    }
    if (route === "POST /signup") {
      // Accounts with an address are created by the game server through the admin API.
      if (body.email || body.phone) throw new AuthError(422, "signup_disabled", "Signups not allowed for this instance");
      const [user] = await sql`insert into auth.users (raw_user_meta_data, is_anonymous) values (${sql.json(body.data ?? {})}, true) returning *`;
      return { body: await signIn(user) };
    }

    if (path === "/user" && (method === "GET" || method === "PUT")) {
      const user = await currentUser(claims);
      return { body: toUser(method === "GET" ? user : await saveUser(user.id, { email: body.email, password: body.password, data: body.data })) };
    }
    if (route === "POST /logout") {
      const user = await currentUser(claims);
      if (query.get("scope") === "local") await sql`delete from auth.refresh_tokens where session_id = ${claims.session_id}`;
      else await sql`delete from auth.refresh_tokens where user_id = ${user.id}`;
      return { status: 204 };
    }

    if (path === "/admin/users" || path.startsWith("/admin/users/")) {
      if (claims?.role !== "service_role") throw new AuthError(403, "not_admin", "User not allowed");
      const id = path.slice("/admin/users/".length);
      if (id && !/^[0-9a-f-]{36}$/i.test(id)) throw new AuthError(404, "validation_failed", "Invalid user id");
      if (!id && method === "GET") {
        const perPage = Math.min(1000, Math.max(1, Number(query.get("per_page")) || 50));
        const page = Math.max(1, Number(query.get("page")) || 1);
        const users = await sql`select * from auth.users order by created_at desc, id limit ${perPage} offset ${(page - 1) * perPage}`;
        const [{ count }] = await sql`select count(*)::int from auth.users`;
        return { body: { users: users.map(toUser), aud: "authenticated" }, headers: { "x-total-count": String(count) } };
      }
      if (!id && method === "POST") {
        checkPassword(body.password);
        return { body: toUser(await saveUser(null, body)) };
      }
      if (id && method === "PUT") return { body: toUser(await saveUser(id, body)) };
      if (id && (method === "GET" || method === "DELETE")) {
        const [user] = method === "GET"
          ? await sql`select * from auth.users where id = ${id}`
          : await sql`delete from auth.users where id = ${id} returning *`;
        if (!user) throw new AuthError(404, "user_not_found", "User not found");
        return { body: method === "GET" ? toUser(user) : {} };
      }
    }
    throw new AuthError(404, "not_found", `Not available in the Windows app: ${route}`);
  }
  return { handle, openLocalSession, joinAsFriend };
}

async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new AuthError(413, "too_large", "Request body too large");
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch { /* Reported below. */ }
  throw new AuthError(400, "bad_json", "Could not parse request body as JSON");
}

function forwardToRest(request, response, path, restPort) {
  const upstream = httpRequest({
    host: "127.0.0.1", port: restPort, path, method: request.method,
    headers: { ...request.headers, host: `127.0.0.1:${restPort}` },
  }, (reply) => {
    response.writeHead(reply.statusCode ?? 502, reply.headers);
    reply.pipe(response);
  });
  upstream.on("error", (error) => {
    if (response.headersSent) return response.destroy();
    response.writeHead(502, { "content-type": "application/json" });
    response.end(JSON.stringify({ message: error.message }));
  });
  request.pipe(upstream);
}

export function sessionCookies(cookieHeader, session, cookieName = COOKIE_NAME) {
  const chunks = createChunks(cookieName, `base64-${encode(session)}`);
  const current = new Set(chunks.map((chunk) => chunk.name));
  const stale = (cookieHeader ?? "").split(";").map((part) => part.split("=")[0].trim())
    .filter((name) => (name === cookieName || name.startsWith(`${cookieName}.`)) && !current.has(name));
  return [
    ...chunks.map(({ name, value }) => `${name}=${value}; Path=/; Max-Age=${COOKIE_SECONDS}; SameSite=Lax`),
    ...stale.map((name) => `${name}=; Path=/; Max-Age=0; SameSite=Lax`),
  ];
}

export function createGateway({ database, jwtSecret, restPort, appUrl, tempDir }) {
  const auth = createAuth(database.sql, jwtSecret);

  async function waitForRest() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const response = await fetch(`http://127.0.0.1:${restPort}/profiles?limit=1`).catch(() => null);
      await response?.body?.cancel();
      if (response && response.status < 500) return;
      await new Promise((done) => setTimeout(done, 100));
    }
    throw new Error("PostgREST did not come back after the restore");
  }

  async function restore(file) {
    await database.restore(file);
    await waitForRest();
  }

  /** Save files and friends, called by the game page from its own address. */
  async function handleLocal(request, response, url, claims, send) {
    if (request.headers.origin !== appUrl) return send(403, { error: "Forbidden" });
    const cors = { "access-control-allow-origin": appUrl, vary: "Origin" };
    if (request.method === "OPTIONS") {
      return send(204, undefined, { ...cors, "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST" });
    }
    if (claims?.email !== LOCAL_PLAYER_EMAIL) return send(403, { error: "Forbidden" }, cors);
    if (url.pathname.startsWith("/local/friends")) {
      const route = `${request.method} ${url.pathname}`;
      if (route === "GET /local/friends") return send(200, server.friends.state(), cors);
      if (route === "POST /local/friends/open") return send(200, await server.friends.setOpen(true), cors);
      if (route === "POST /local/friends/close") return send(200, await server.friends.setOpen(false), cors);
      if (route === "POST /local/friends/internet/open") return send(200, await server.friends.openInternet(), cors);
      if (route === "POST /local/friends/internet/direct") return send(200, await server.friends.openDirect(), cors);
      if (route === "POST /local/friends/internet/close") return send(200, await server.friends.closeInternet(), cors);
      if (route === "POST /local/friends/renew") return send(200, await server.friends.renew(), cors);
      return send(404, { error: "Not found" }, cors);
    }
    const temporary = join(tempDir, `transfer-${randomUUID()}${SAVE_EXTENSION}`);
    try {
      const route = `${request.method} ${url.pathname}`;
      if (route === "GET /local/saves") return send(200, { saves: await database.saves.list() }, cors);
      if (route === "GET /local/saves/export") {
        await database.exportTo(temporary);
        response.writeHead(200, { ...cors, "content-type": "application/octet-stream", "content-length": (await stat(temporary)).size, "cache-control": "no-store" });
        return await pipeline(createReadStream(temporary), response);
      }
      if (route === "POST /local/saves/restore") {
        const name = url.searchParams.get("name");
        if (name) {
          await restore(await database.saves.resolve(name));
        } else {
          await pipeline(request, createWriteStream(temporary));
          await restore(temporary);
        }
        return send(200, { success: true }, cors);
      }
      return send(404, { error: "Not found" }, cors);
    } catch (error) {
      if (response.headersSent) return response.destroy();
      if (!(error instanceof SaveError)) console.error("[saves]", error);
      return send(error instanceof SaveError ? 400 : 500, { error: error instanceof SaveError ? error.message : "Erreur serveur" }, cors);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname.startsWith("/rest/v1")) {
      return forwardToRest(request, response, `${url.pathname.slice("/rest/v1".length) || "/"}${url.search}`, restPort);
    }
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
      response.end(body === undefined ? undefined : JSON.stringify(body));
    };
    const claims = verifyJwt(request.headers.authorization?.replace(/^Bearer /i, ""), jwtSecret);
    try {
      // The game server relays requests from friends and marks them as forwarded.
      if (url.pathname.startsWith("/local/") && Object.keys(request.headers).some((name) => name.startsWith("x-forwarded-"))) {
        throw new AuthError(403, "forbidden", "Forbidden");
      }
      if (url.pathname === "/local/session" && request.method === "GET") {
        // Refuses other host names, which a web page could point at this address.
        if (!/^127\.0\.0\.1:\d+$/.test(request.headers.host ?? "")) throw new AuthError(403, "forbidden", "Forbidden");
        return send(302, undefined, { location: `${appUrl}/dashboard`, "set-cookie": sessionCookies(request.headers.cookie, await auth.openLocalSession()) });
      }
      if (url.pathname.startsWith("/local/")) return await handleLocal(request, response, url, claims, send);
      if (!url.pathname.startsWith("/auth/v1/")) throw new AuthError(404, "not_found", "Not found");
      const result = await auth.handle({
        method: request.method,
        path: url.pathname.slice("/auth/v1".length),
        query: url.searchParams,
        claims,
        body: await readJson(request),
      });
      send(result.status ?? 200, result.body, result.headers);
    } catch (error) {
      if (!(error instanceof AuthError)) console.error("[auth]", error);
      send(error.status ?? 500, { code: error.status ?? 500, error_code: error.code ?? "unexpected_failure", msg: error.status ? error.message : "Internal error" });
    }
  });
  server.keepAliveTimeout = 65_000;
  // Set by the launcher once the game server is ready.
  server.friends = null;
  server.joinAsFriend = auth.joinAsFriend;
  return server;
}
