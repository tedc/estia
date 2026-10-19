-- Three roles, on purpose (docs/architecture.md):
--   registro       owns the schema and runs migrations; never used by the running app.
--   registro_app   used by the API for school data; not the owner, no BYPASSRLS: RLS always applies.
--   registro_auth  used only by sign-in (Better Auth): users and auth tables, no school data.
CREATE ROLE registro_app LOGIN PASSWORD 'registro_app';
CREATE ROLE registro_auth LOGIN PASSWORD 'registro_auth';
GRANT CONNECT ON DATABASE registro TO registro_app, registro_auth;

CREATE DATABASE registro_test OWNER registro;
GRANT CONNECT ON DATABASE registro_test TO registro_app, registro_auth;
