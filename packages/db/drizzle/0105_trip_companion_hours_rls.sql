-- RLS, grants and guards for the hours of the companions (0104): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('trip_companion_hours'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON trip_companion_hours TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON trip_companion_hours TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON trip_companion_hours FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
