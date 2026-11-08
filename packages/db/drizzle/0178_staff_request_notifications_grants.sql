-- Grants for PERS-1 (0177). No new table: schools already has its RLS, notification_outbox too.
-- Only the principal changes the column (STAFF_DECIDERS.writers, the API checks it).
GRANT UPDATE (staff_principal_told_of_delegated) ON schools TO registro_app;
