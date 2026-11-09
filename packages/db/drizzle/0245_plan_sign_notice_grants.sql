-- Grants for PLAN-4 (0244). No new table: schools already has its RLS, notification_outbox too.
-- The presidenza changes the column (PLAN_SIGN_NOTICE, the API checks it).
GRANT UPDATE (plan_sign_notice_kinds) ON schools TO registro_app;
