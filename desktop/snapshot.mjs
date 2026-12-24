import postgres from "postgres";

/** Row count and checksum of every game table, to prove that nothing changed. */
export async function snapshot(databaseUrl) {
  const sql = postgres(databaseUrl, { max: 1 });
  try {
    const tables = await sql`select tablename from pg_tables where schemaname = 'public' order by 1`;
    const result = {};
    for (const { tablename } of tables) {
      const [row] = await sql`select count(*)::int as count, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as hash from ${sql(tablename)} t`;
      result[tablename] = `${row.count}:${row.hash}`;
    }
    return result;
  } finally {
    await sql.end();
  }
}
