#!/bin/sh
# Checks per-service database isolation on a running local stack. Run from the repo root.
set -eu

compose() { docker compose --env-file .env -f infra/docker-compose.yml "$@"; }
psql_as() { compose exec -T postgres psql -v ON_ERROR_STOP=1 -X -q -U "$1" -d "$2" -c "$3"; }

psql_as booking booking 'SELECT 1' >/dev/null
echo 'ok: booking role connects to booking database'

if out="$(psql_as booking catalog 'SELECT 1' 2>&1)"; then
  echo 'FAIL: booking role connected to catalog database' >&2
  exit 1
fi
case "$out" in
  *'permission denied for database'*) echo 'ok: booking role is rejected on catalog database' ;;
  *) echo "FAIL: unexpected error: $out" >&2; exit 1 ;;
esac

superuser="$(compose exec -T postgres printenv POSTGRES_USER | tr -d '\r')"
psql_as "$superuser" ai 'CREATE EXTENSION IF NOT EXISTS vector; DROP EXTENSION vector;'
echo 'ok: pgvector extension is available'
