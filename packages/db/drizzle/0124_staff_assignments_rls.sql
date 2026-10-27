-- RLS, grants and guards for the assignments of the organigram (0123): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('staff_assignments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_assignments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON staff_assignments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_assignments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
