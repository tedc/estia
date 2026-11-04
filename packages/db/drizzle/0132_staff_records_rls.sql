-- RLS, grants and guards for the degrees of the personnel (0131); the new columns of
-- staff_contracts and protocol_files are covered by the grants they already have.
SELECT registro_enable_tenant_rls('staff_degrees'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_degrees TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON staff_degrees TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_degrees FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
