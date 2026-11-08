-- RLS and grants for the browsers subscribed to push (0225): not an act, but ended in place
-- (revoked_at, revoked_reason), never deleted; endpoint and keys never change. What a push says
-- is a column of schools.
SELECT registro_enable_tenant_rls('push_subscriptions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON push_subscriptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (revoked_at, revoked_reason) ON push_subscriptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (push_detail) ON schools TO registro_app;
