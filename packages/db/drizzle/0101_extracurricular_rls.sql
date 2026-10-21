-- RLS, grants and guards for extracurricular activities (0100): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('extracurricular_activities'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON extracurricular_activities TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON extracurricular_activities TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON extracurricular_activities FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
