-- RLS, grants and guards for the extra lesson days (0097): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('calendar_extra_days'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON calendar_extra_days TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON calendar_extra_days TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON calendar_extra_days FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
