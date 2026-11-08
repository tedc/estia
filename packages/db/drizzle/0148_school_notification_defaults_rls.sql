-- RLS and grants for the school's notification defaults (CONF-3): one row per kind and channel
-- the school decided, changed in place (every change is in audit_log), never deleted: without a
-- row the register's suggestion applies.
SELECT registro_enable_tenant_rls('school_notification_defaults'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON school_notification_defaults TO registro_app;--> statement-breakpoint
GRANT UPDATE (mode, updated_at) ON school_notification_defaults TO registro_app;
