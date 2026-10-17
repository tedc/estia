-- Two roles, on purpose (docs/architecture.md › Multi-tenant):
--   registro      owns the schema and runs migrations; never used by the running app.
--   registro_app  used by the API; not the owner and without BYPASSRLS, so RLS always applies.
CREATE ROLE registro_app LOGIN PASSWORD 'registro_app';
GRANT CONNECT ON DATABASE registro TO registro_app;

CREATE DATABASE registro_test OWNER registro;
GRANT CONNECT ON DATABASE registro_test TO registro_app;
