// Runs the unmodified web game on one Windows PC: PostgreSQL, PostgREST, the
// local gateway and the standalone Next.js server. No Docker, no internet.
import { spawn } from "node:child_process";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import { closeSync, existsSync, openSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { startDatabase } from "./database.mjs";
import { createFriends } from "./friends.mjs";
import { createGateway, sessionCookies, signJwt } from "./gateway.mjs";
import { varyLoopbackSource } from "../src/lib/net/loopback-source.mjs";

const HOST = "127.0.0.1";
const root = resolve(import.meta.dirname, "..");

const isFree = (port) => new Promise((done) => {
  const server = createServer();
  server.once("error", () => done(false));
  server.listen(port, HOST, () => server.close(() => done(true)));
});

// Not left to Windows: it would pick from the ports it lends to every program's own
// connections (49152 and up), and another one could take it before ours starts.
export async function freePort() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const port = randomInt(20_000, 47_000);
    if (await isFree(port)) return port;
  }
  throw new Error("no free port on this PC");
}

// The browser stores the player's display settings per address, so the port must
// stay the same from one launch to the next unless something else took it.
async function gamePort(dataDir) {
  const file = join(dataDir, "port");
  const saved = Number(await readFile(file, "utf8").catch(() => 0));
  if (saved) {
    const server = createServer();
    const available = await new Promise((done) => {
      server.once("error", () => done(false));
      server.listen(saved, HOST, () => done(true));
    });
    if (available) {
      await new Promise((done) => server.close(done));
      return saved;
    }
  }
  const port = await freePort();
  await writeFile(file, String(port));
  return port;
}

// Windows releases the pipe when the process ends, even after a crash.
async function lockDataDir(dataDir) {
  const lock = createServer();
  lock.listen(`\\\\.\\pipe\\my-heroes-${createHash("sha256").update(resolve(dataDir).toLowerCase()).digest("hex")}`);
  try {
    await once(lock, "listening");
  } catch (error) {
    throw new Error("My Heroes is already running with this data folder", { cause: error });
  }
  return () => new Promise((done) => lock.close(done));
}

async function run(output, command, args, allowFailure = false) {
  // pg_ctl hands its streams to the server, so piping them would never end.
  const child = spawn(command, args, { stdio: ["ignore", output, output], windowsHide: true });
  const [code] = await once(child, "exit");
  if (code !== 0 && !allowFailure) throw new Error(`${command} ${args[0]} exited with code ${code}`);
  return code;
}

async function waitForHttp(url, child, name) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.startError) throw child.startError;
    if (child.exitCode !== null) throw new Error(`${name} stopped with code ${child.exitCode}`);
    try {
      const response = await fetch(url, { redirect: "manual" });
      await response.body?.cancel();
      if (response.status < 500) return;
    } catch { /* Not listening yet. */ }
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`${name} did not start in time`);
}

async function loadSecrets(dataDir) {
  const file = join(dataDir, "secrets.json");
  if (existsSync(file)) return JSON.parse(await readFile(file, "utf8"));
  const secret = () => randomBytes(32).toString("hex");
  const secrets = { postgres: secret(), authenticator: secret(), jwt: secret() };
  await writeFile(file, JSON.stringify(secrets), { mode: 0o600 });
  return secrets;
}

/**
 * `onCrash` is told when a server stops by itself after a successful start.
 * `onFriends` is told when the game opens to friends or closes.
 * `network` replaces the router and the address servers in checks.
 * @param {{ dataDir: string, runtimeDir?: string, appDir?: string, port?: number,
 *   onCrash?: (name: string, code: number | null) => void, onFriends?: (open: boolean) => void, network?: object }} options
 */
export async function startStack({
  dataDir,
  runtimeDir = join(root, ".desktop", "runtime"),
  appDir = join(root, ".next", "standalone"),
  port,
  onCrash,
  onFriends,
  network,
}) {
  varyLoopbackSource();
  const unlock = await lockDataDir(dataDir);
  await mkdir(join(dataDir, "logs"), { recursive: true });
  const secrets = await loadSecrets(dataDir);
  const log = (name) => openSync(join(dataDir, "logs", `${name}.log`), "a");
  const setupLog = log("setup");
  const closers = [unlock];
  let running = false;
  const stop = async () => {
    running = false;
    while (closers.length) await closers.pop()().catch((error) => console.error("[stop]", error.message));
    closeSync(setupLog);
  };
  const startProcess = (name, command, options) => {
    const output = log(name);
    const child = spawn(command, options.args ?? [], { ...options, stdio: ["ignore", output, output], windowsHide: true });
    closeSync(output);
    // A program that cannot start has no exit code: waitForHttp reports it.
    child.once("error", (error) => { child.startError = error; });
    child.once("exit", (code) => { if (running) onCrash?.(name, code); });
    closers.push(async () => {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
      child.kill();
      await once(child, "exit");
    });
    return child;
  };

  try {
    const dbPort = await freePort();
    const database = await startDatabase({
      dataDir, binDir: join(runtimeDir, "pgsql", "bin"), host: HOST, port: dbPort, secrets, closers,
      run: (...args) => run(setupLog, ...args),
    });
    const { databaseUrl } = database;

    const restPort = await freePort();
    const rest = startProcess("rest", join(runtimeDir, "postgrest", "postgrest.exe"), {
      env: {
        SystemRoot: process.env.SystemRoot,
        PATH: join(runtimeDir, "pgsql", "bin"),
        PGRST_DB_URI: `postgresql://authenticator:${secrets.authenticator}@${HOST}:${dbPort}/${database.databaseName}`,
        PGRST_DB_SCHEMAS: "public",
        PGRST_DB_EXTRA_SEARCH_PATH: "public,extensions",
        PGRST_DB_ANON_ROLE: "anon",
        PGRST_DB_MAX_ROWS: "1000",
        PGRST_JWT_SECRET: secrets.jwt,
        PGRST_SERVER_HOST: HOST,
        PGRST_SERVER_PORT: String(restPort),
      },
    });
    await waitForHttp(`http://${HOST}:${restPort}/`, rest, "PostgREST");

    const appPort = port ?? await gamePort(dataDir);
    const url = `http://${HOST}:${appPort}`;
    const gateway = createGateway({ database, jwtSecret: secrets.jwt, restPort, appUrl: url, tempDir: dataDir });
    gateway.listen(0, HOST);
    await once(gateway, "listening");
    closers.push(async () => {
      gateway.closeAllConnections();
      await new Promise((done) => gateway.close(done));
    });
    const supabaseUrl = `http://${HOST}:${gateway.address().port}`;
    const issuedAt = Math.floor(Date.now() / 1000);
    const key = (role) => signJwt({ role, iss: "my-heroes", iat: issuedAt, exp: issuedAt + 10 * 365 * 86400 }, secrets.jwt);
    const anonKey = key("anon");
    const serviceRoleKey = key("service_role");

    const startUrl = `${supabaseUrl}/local/session`;
    const app = startProcess("game", process.execPath, {
      args: ["server.js"],
      cwd: appDir,
      env: {
        // The Windows app runs the server with its own program instead of node.exe.
        ELECTRON_RUN_AS_NODE: "1",
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        HOSTNAME: HOST,
        PORT: String(appPort),
        // Browsers open fewer connections when they can keep the ones they have.
        KEEP_ALIVE_TIMEOUT: "65000",
        APP_PUBLIC_URL: url,
        LOCAL_SESSION_URL: startUrl,
        SUPABASE_URL: supabaseUrl,
        SUPABASE_ANON_KEY: anonKey,
        SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey,
        USE_SMTP: "false",
        ADMIN_SEED_DISABLED: "true",
      },
    });
    await waitForHttp(url, app, "My Heroes");
    gateway.friends = await createFriends({
      dataDir, appPort, sessionUrl: startUrl, joinAsFriend: gateway.joinAsFriend, sessionCookies, onChange: onFriends, network,
    });
    closers.push(() => gateway.friends.close());
    running = true;
    return { url, startUrl, supabaseUrl, anonKey, serviceRoleKey, databaseUrl, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dataDir = resolve(process.argv[2] ?? join(root, ".desktop", "data"));
  const started = Date.now();
  const stack = await startStack({ dataDir, port: Number(process.env.PORT) || undefined });
  console.log(`My Heroes: ${stack.startUrl} (${Date.now() - started} ms)`);
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => void stack.stop().then(() => process.exit(0)));
}
