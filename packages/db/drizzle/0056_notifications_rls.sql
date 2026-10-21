-- RLS and grants for the notification outbox and preferences (0055).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['notification_outbox', 'notification_preferences']) AS t;--> statement-breakpoint

-- The outbox is never deleted: the worker only moves the delivery state.
GRANT SELECT, INSERT ON notification_outbox TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, attempts, sent_at, last_error) ON notification_outbox TO registro_app;--> statement-breakpoint
-- Preferences are a person's settings: changed, not an act.
GRANT SELECT, INSERT, UPDATE ON notification_preferences TO registro_app;
