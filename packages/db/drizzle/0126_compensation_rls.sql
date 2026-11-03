-- RLS, grants and guards for the MOF budget (0125): allocations, variations and lines are
-- recorded, then only cancelled; amounts change by variations, never by editing.
SELECT registro_enable_tenant_rls('compensation_funds'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('compensation_variations'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('compensation_lines'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON compensation_funds, compensation_variations, compensation_lines TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON compensation_funds, compensation_variations, compensation_lines TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON compensation_funds FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON compensation_variations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON compensation_lines FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
