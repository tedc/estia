-- RLS, grants and act protection for class register annotations (0029). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('class_events');--> statement-breakpoint

GRANT SELECT, INSERT ON class_events TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON class_events TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON class_events FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
