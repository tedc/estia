-- RLS, grants and guards for the answers of each guardian (0119): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('consent_guardian_answers'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON consent_guardian_answers TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON consent_guardian_answers TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON consent_guardian_answers FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
