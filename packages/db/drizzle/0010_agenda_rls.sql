-- RLS, grants and act protection for the agenda (0009). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('assessments');--> statement-breakpoint

-- A planned assessment is traced like an act: insert, read, cancel once. No DELETE.
GRANT SELECT, INSERT ON assessments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON assessments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON assessments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
