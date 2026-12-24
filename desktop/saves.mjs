// Save files: every game table as gzipped text, one row per line. A save holds
// data only, never SQL, so opening one received from somebody else is safe.
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import postgres from "postgres";
import { runMigrations } from "../scripts/migrate-db.mjs";

const FORMAT = 1;
const BATCH_CHARACTERS = 1_000_000;
const DAY_MS = 86_400_000;
export const SAVE_EXTENSION = ".mhsave";
// Automatic saves kept for each reason. The name is what the player reads.
const KEPT_SAVES = { quotidienne: 7, "avant-mise-a-jour": 3, "avant-restauration": 3 };

export class SaveError extends Error {}

const listTables = (sql) => sql`
  select schemaname || '.' || tablename as name from pg_tables
  where schemaname = 'public' or (schemaname = 'auth' and tablename = 'users') order by 1`;

async function* serialize(tx) {
  const migrations = (await tx`select version from supabase_migrations.schema_migrations order by version`).map((row) => row.version);
  yield `${JSON.stringify({ app: "my-heroes", format: FORMAT, createdAt: new Date().toISOString(), migrations })}\n`;
  for (const { name } of await listTables(tx)) {
    for await (const rows of tx`select row_to_json(t)::text as line from ${tx(name)} t`.cursor(50)) {
      for (const { line } of rows) yield `${name}\t${line}\n`;
    }
  }
}

export async function writeSave(sql, file) {
  const partial = `${file}.partial`;
  try {
    await sql.begin("isolation level repeatable read read only", (tx) =>
      pipeline(Readable.from(serialize(tx)), createGzip(), createWriteStream(partial)));
    const handle = await open(partial, "r+");
    await handle.sync();
    await handle.close();
    await rename(partial, file);
  } finally {
    await rm(partial, { force: true });
  }
}

async function* readLines(file) {
  const source = createReadStream(file);
  const unzipped = source.pipe(createGunzip());
  source.on("error", (error) => unzipped.destroy(error));
  let rest = "";
  try {
    for await (const chunk of unzipped.setEncoding("utf8")) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop();
      yield* lines;
    }
  } catch (error) {
    throw new SaveError("Fichier de sauvegarde illisible ou incomplet.", { cause: error });
  } finally {
    source.destroy();
  }
  if (rest) yield rest;
}

/** Fills an empty database with a save, then brings it to the current schema. */
export async function loadSave({ file, databaseUrl, bootstrap, knownMigrations }) {
  const lines = readLines(file);
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  try {
    let header = null;
    try {
      header = JSON.parse((await lines.next()).value ?? "");
    } catch (error) {
      throw new SaveError("Ce fichier n'est pas une sauvegarde My Heroes.", { cause: error });
    }
    if (header?.app !== "my-heroes" || !Array.isArray(header.migrations)) throw new SaveError("Ce fichier n'est pas une sauvegarde My Heroes.");
    if (header.format !== FORMAT || header.migrations.some((version) => !knownMigrations.includes(version))) {
      throw new SaveError("Cette sauvegarde vient d'une version plus récente du jeu. Mettez My Heroes à jour, puis réessayez.");
    }

    await sql.unsafe(bootstrap);
    await runMigrations({ databaseUrl, required: true, versions: header.migrations });
    await sql.begin(async (tx) => {
      const tables = new Set((await listTables(tx)).map((row) => row.name));
      await tx`truncate ${tx.unsafe([...tables].map((name) => `${name}`).join(", "))} cascade`;
      // Rows arrive table by table: skip foreign keys and triggers while loading.
      await tx`set local session_replication_role = replica`;
      let batch = [];
      let table = null;
      let size = 0;
      const flush = async () => {
        if (!batch.length) return;
        await tx`insert into ${tx(table)} overriding system value
          select * from jsonb_populate_recordset(null::${tx(table)}, ${`[${batch.join(",")}]`}::text::jsonb)`;
        batch = [];
        size = 0;
      };
      for await (const line of lines) {
        const separator = line.indexOf("\t");
        const name = line.slice(0, separator);
        if (!tables.has(name)) throw new SaveError("Fichier de sauvegarde invalide.");
        if (name !== table || size > BATCH_CHARACTERS) await flush();
        table = name;
        batch.push(line.slice(separator + 1));
        size += line.length;
      }
      await flush();
      const sequences = await tx`
        select c.table_schema || '.' || c.table_name as name, c.column_name as column,
          pg_get_serial_sequence(c.table_schema || '.' || c.table_name, c.column_name) as sequence
        from information_schema.columns c where c.table_schema = 'public' and c.is_identity = 'YES'`;
      for (const { name, column, sequence } of sequences) {
        await tx`select setval(${sequence}::regclass, coalesce(max(${tx(column)}), 0) + 1, false) from ${tx(name)}`;
      }
    });
    await runMigrations({ databaseUrl, required: true });
  } finally {
    await lines.return();
    await sql.end({ timeout: 5 });
  }
}

/** Automatic saves, in a folder that survives even a damaged database. */
export function createSaveFolder(directory) {
  const list = async () => {
    await mkdir(directory, { recursive: true });
    const saves = [];
    for (const name of await readdir(directory)) {
      const reason = Object.keys(KEPT_SAVES).find((key) => name.startsWith(`${key}_`));
      if (!reason || !name.endsWith(SAVE_EXTENSION)) continue;
      const { mtimeMs, size } = await stat(join(directory, name));
      saves.push({ name, reason, createdAt: new Date(mtimeMs).toISOString(), size });
    }
    return saves.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  };
  return {
    list,
    async create(sql, reason) {
      await mkdir(directory, { recursive: true });
      await writeSave(sql, join(directory, `${reason}_${new Date().toISOString().replace(/[:.]/g, "-")}${SAVE_EXTENSION}`));
      const older = (await list()).filter((save) => save.reason === reason).slice(KEPT_SAVES[reason]);
      for (const { name } of older) await rm(join(directory, name), { force: true });
    },
    async isDailySaveDue() {
      const latest = (await list()).find((save) => save.reason === "quotidienne");
      return !latest || Date.now() - Date.parse(latest.createdAt) > DAY_MS;
    },
    async resolve(name) {
      if (!(await list()).some((save) => save.name === name)) throw new SaveError("Sauvegarde introuvable.");
      return join(directory, basename(name));
    },
  };
}
