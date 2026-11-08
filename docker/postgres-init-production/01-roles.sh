#!/bin/sh
# Production twin of docker/postgres-init/01-roles.sql (docs/deploy.md): the same three roles,
# with the passwords chosen by whoever installs the register, never fixed in the repository.
#   POSTGRES_USER (registro)  owns the schema and runs migrations; never used by the running app.
#   registro_app              the API, school data; not the owner, no BYPASSRLS: RLS always applies.
#   registro_auth             sign-in only (Better Auth): users and auth tables, no school data.
# Runs once, on the first start of an empty data volume.
set -eu
: "${REGISTRO_APP_PASSWORD:?set REGISTRO_APP_PASSWORD}"
: "${REGISTRO_AUTH_PASSWORD:?set REGISTRO_AUTH_PASSWORD}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_password="$REGISTRO_APP_PASSWORD" -v auth_password="$REGISTRO_AUTH_PASSWORD" \
  -v db="$POSTGRES_DB" <<'SQL'
CREATE ROLE registro_app LOGIN PASSWORD :'app_password';
CREATE ROLE registro_auth LOGIN PASSWORD :'auth_password';
GRANT CONNECT ON DATABASE :"db" TO registro_app, registro_auth;
SQL
