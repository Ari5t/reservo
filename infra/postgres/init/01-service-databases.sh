#!/bin/sh
# Runs once, on an empty data volume. One login role and one database per service;
# CONNECT is revoked from PUBLIC so a service role cannot open another service's database.
# Extensions (vector, btree_gist) are created by each service's own migrations.
set -eu

for service in auth catalog booking payments notifications reviews ai; do
  password_var="$(echo "$service" | tr '[:lower:]' '[:upper:]')_DB_PASSWORD"
  password="$(printenv "$password_var")" || { echo "missing $password_var" >&2; exit 1; }

  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v name="$service" -v pass="$password" <<'SQL'
CREATE ROLE :"name" LOGIN PASSWORD :'pass';
CREATE DATABASE :"name" OWNER :"name";
REVOKE CONNECT ON DATABASE :"name" FROM PUBLIC;
SQL
done
