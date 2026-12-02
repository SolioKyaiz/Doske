#!/usr/bin/env bash
# Applies every migration to a throwaway Postgres and runs the access-rule tests.
# Uses DATABASE_URL if set (CI); otherwise starts a temporary local cluster.
set -euo pipefail
cd "$(dirname "$0")/.."

cleanup() { :; }
if [[ -z "${DATABASE_URL:-}" ]]; then
  PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)"
  [[ -x "$PG_BIN/initdb" ]] || PG_BIN="$(dirname "$(command -v initdb)")"
  DATA_DIR="$(mktemp -d)"
  PORT=55432
  "$PG_BIN/initdb" -D "$DATA_DIR" -U postgres -A trust >/dev/null
  "$PG_BIN/pg_ctl" -D "$DATA_DIR" -o "-p $PORT -k $DATA_DIR" -w start >/dev/null
  cleanup() { "$PG_BIN/pg_ctl" -D "$DATA_DIR" -m fast stop >/dev/null; rm -rf "$DATA_DIR"; }
  DATABASE_URL="postgresql://postgres@localhost:$PORT/postgres?host=$DATA_DIR"
fi
trap cleanup EXIT

run() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q "$@"; }

run -f supabase/tests/auth_stub.sql
for migration in supabase/migrations/*.sql; do
  echo "applying $migration"
  run -f "$migration"
done
run -f supabase/tests/rls_test.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
