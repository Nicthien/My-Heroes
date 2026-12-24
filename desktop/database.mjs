// The local PostgreSQL server and the one database that holds the player's games.
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import postgres from "postgres";
import { listMigrationFiles, runMigrations } from "../scripts/migrate-db.mjs";
import { createSaveFolder, loadSave, writeSave } from "./saves.mjs";

const NAME = "myheroes";
const RESTORED = `${NAME}_restored`;
const PREVIOUS = `${NAME}_previous`;

const readSql = (name) => readFile(join(import.meta.dirname, name), "utf8");

/** Starts PostgreSQL, creating it on first launch. `run` resolves to an exit code. */
export async function startDatabase({ dataDir, binDir, host, port, secrets, run, closers }) {
  const cluster = join(dataDir, "database");
  const ready = join(cluster, "ready");
  const pg = (name) => join(binDir, `${name}.exe`);
  const urlOf = (database) => `postgresql://postgres:${secrets.postgres}@${host}:${port}/${database}`;

  const firstLaunch = !existsSync(ready);
  if (firstLaunch) {
    // Without the marker, a previous first launch stopped before any game existed.
    await rm(cluster, { recursive: true, force: true });
    const passwordFile = join(dataDir, "initdb-password");
    await writeFile(passwordFile, secrets.postgres);
    try {
      await run(pg("initdb"), [
        "-D", cluster, "-U", "postgres", "-A", "scram-sha-256", `--pwfile=${passwordFile}`, "-E", "UTF8",
        "--locale=C", "--locale-provider=builtin", "--builtin-locale=C.UTF-8",
      ]);
    } finally {
      await rm(passwordFile, { force: true });
    }
  } else if (await run(pg("pg_ctl"), ["status", "-D", cluster], true) === 0) {
    // The app was killed earlier and left its database running.
    await run(pg("pg_ctl"), ["stop", "-D", cluster, "-m", "fast", "-w"]);
  }

  await run(pg("pg_ctl"), [
    "start", "-D", cluster, "-w", "-l", join(dataDir, "logs", "database.log"), "-o", `-p ${port} -h ${host}`,
  ]);
  closers.push(() => run(pg("pg_ctl"), ["stop", "-D", cluster, "-m", "fast", "-w"]));

  const server = postgres(urlOf("postgres"), { max: 1, onnotice: () => {} });
  closers.push(() => server.end({ timeout: 5 }));
  const drop = (name) => server`drop database if exists ${server(name)} with (force)`;

  if (firstLaunch) {
    await server.unsafe(await readSql("roles.sql"));
    await server.unsafe(`alter role authenticator password '${secrets.authenticator}'`);
    await server`create database ${server(NAME)}`;
    const setup = postgres(urlOf(NAME), { max: 1, onnotice: () => {} });
    await setup.unsafe(await readSql("bootstrap.sql"));
    await setup.end();
    await writeFile(ready, "");
  } else {
    // A restore interrupted by a crash leaves the games in place, but closed.
    await server`alter database ${server(NAME)} allow_connections true`;
    await drop(RESTORED);
    await drop(PREVIOUS);
  }

  const databaseUrl = urlOf(NAME);
  const sql = postgres(databaseUrl, { max: 5, onnotice: () => {} });
  closers.push(() => sql.end({ timeout: 5 }));
  const saves = createSaveFolder(join(dataDir, "sauvegardes"));

  if (!firstLaunch) {
    const pending = await runMigrations({ databaseUrl, required: true, mode: "status" });
    if (pending.length) await saves.create(sql, "avant-mise-a-jour");
    else if (await saves.isDailySaveDue()) await saves.create(sql, "quotidienne");
  }
  await runMigrations({ databaseUrl, required: true });
  // The game server is not running yet, so a lock can only come from a crash.
  await sql`update public.games set ai_runner_locked_at = null where ai_runner_locked_at is not null`;

  /** Replaces every game with a save. Current games stay untouched if it fails. */
  async function restore(file) {
    await drop(RESTORED);
    await server`create database ${server(RESTORED)}`;
    try {
      await loadSave({
        file,
        databaseUrl: urlOf(RESTORED),
        bootstrap: await readSql("bootstrap.sql"),
        knownMigrations: (await listMigrationFiles()).map((migration) => migration.version),
      });
      await saves.create(sql, "avant-restauration");
      await server`alter database ${server(NAME)} allow_connections false`;
      await server`select pg_terminate_backend(pid, 5000) from pg_stat_activity where datname in (${NAME}, ${RESTORED})`;
      await server.begin(async (tx) => {
        await tx`alter database ${tx(NAME)} rename to ${tx(PREVIOUS)}`;
        await tx`alter database ${tx(RESTORED)} rename to ${tx(NAME)}`;
      });
    } catch (error) {
      await server`alter database ${server(NAME)} allow_connections true`;
      await drop(RESTORED);
      throw error;
    }
    await drop(PREVIOUS);
  }

  let restoring = null;
  return {
    sql,
    databaseUrl,
    databaseName: NAME,
    saves,
    exportTo: (file) => writeSave(sql, file),
    restore(file) {
      restoring ??= restore(file).finally(() => { restoring = null; });
      return restoring;
    },
  };
}
