-- RLS, grants and act protection for health notes (0035). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('student_health_notes');--> statement-breakpoint

GRANT SELECT, INSERT ON student_health_notes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_health_notes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_health_notes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
