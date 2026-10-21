-- RLS, grants and guards for the needs of a plan (0095): recorded, then only annulled.
SELECT registro_enable_tenant_rls('student_plan_needs'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_plan_needs TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_plan_needs TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_plan_needs FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
