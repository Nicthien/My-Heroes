#!/usr/bin/env bash
# Backs up the online game's database, then restores the file into a throwaway
# container and compares every table of the game and of the accounts.
# Only reads the real database. Steps and context: docs/BASCULE-VPS.md.
#   ./backup-and-verify.sh <output directory>
set -euo pipefail
umask 077 # the files hold players' accounts

DB_CONTAINER="${DB_CONTAINER:-supabase-db}"
DB_USER="${DB_USER:-supabase_admin}"
OUT="${1:?usage: backup-and-verify.sh <output directory>}"
STAMP="$(date +%Y%m%d-%H%M%S)"
FILE="$OUT/myheroes-$STAMP.dump"
TRIAL="mh-restore-trial-$STAMP"

mkdir -p "$OUT"
IMAGE="$(docker inspect "$DB_CONTAINER" --format '{{.Config.Image}}')"
trap 'docker rm -f -v "$TRIAL" >/dev/null 2>&1 || true' EXIT

# One line per table: name, row count, fingerprint of the contents.
fingerprint() { # container, database
  docker exec -i "$1" psql -X -q -v ON_ERROR_STOP=1 -h 127.0.0.1 -U "$DB_USER" -d "$2" -At <<'SQL'
select format('select %L, count(*), md5(coalesce(string_agg(md5(t::text), '''' order by md5(t::text)), '''')) from %I.%I t;',
              table_schema || '.' || table_name, table_schema, table_name)
from information_schema.tables
where table_type = 'BASE TABLE' and table_schema in ('public', 'auth')
order by table_schema, table_name
\gexec
SQL
}

echo "==> Backup of $DB_CONTAINER ($IMAGE)"
docker exec "$DB_CONTAINER" pg_dump -h 127.0.0.1 -U "$DB_USER" -d postgres -Fc > "$FILE"
fingerprint "$DB_CONTAINER" postgres > "$OUT/tables-$STAMP.txt"
[ -s "$OUT/tables-$STAMP.txt" ] || { echo "FAILED: no table found" >&2; exit 1; }
(cd "$OUT" && sha256sum "$(basename "$FILE")" > "$(basename "$FILE").sha256")

echo "==> Trial restore in $TRIAL (no network, removed at the end)"
docker run -d --name "$TRIAL" --network none -e POSTGRES_PASSWORD="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')" "$IMAGE" >/dev/null
# The first start restarts once: wait for the final server, not the setup one.
for i in $(seq 90); do
  docker exec "$TRIAL" psql -X -h 127.0.0.1 -U "$DB_USER" -d postgres -Atc 'select 1' >/dev/null 2>&1 && ready=$((${ready:-0} + 1)) || ready=0
  [ "$ready" -ge 5 ] && break
  sleep 1
done
[ "${ready:-0}" -ge 5 ] || { echo "FAILED: the trial database did not start" >&2; docker logs --tail 20 "$TRIAL" >&2; exit 1; }
docker exec "$TRIAL" createdb -h 127.0.0.1 -U "$DB_USER" -T template0 restored
# Extensions tied to the "postgres" database can complain: the comparison decides.
docker exec -i "$TRIAL" pg_restore -h 127.0.0.1 -U "$DB_USER" -d restored < "$FILE" 2> "$OUT/restore-$STAMP.log" || true
fingerprint "$TRIAL" restored > "$OUT/restored-$STAMP.txt"

if ! diff "$OUT/tables-$STAMP.txt" "$OUT/restored-$STAMP.txt"; then
  echo "FAILED: the restored copy differs. If players were connected, stop the game and run this again." >&2
  exit 1
fi
echo "==> OK: $(wc -l < "$OUT/tables-$STAMP.txt") tables identical, $(awk -F'|' '{n += $2} END {print n}' "$OUT/tables-$STAMP.txt") rows"
ls -lh "$FILE"
