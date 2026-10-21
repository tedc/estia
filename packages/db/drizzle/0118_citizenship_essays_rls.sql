-- RLS, grants and guards for the citizenship essays (0117): recorded, then only cancelled.
SELECT registro_enable_tenant_rls('citizenship_essays'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON citizenship_essays TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON citizenship_essays TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON citizenship_essays FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
