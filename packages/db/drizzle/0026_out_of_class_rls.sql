-- RLS, grants and act protection for out-of-class activities (0025). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('out_of_class_activities');--> statement-breakpoint

GRANT SELECT, INSERT ON out_of_class_activities TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON out_of_class_activities TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON out_of_class_activities FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
