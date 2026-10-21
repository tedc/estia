-- RLS, grants and act protection for attachments (0057).
SELECT registro_enable_tenant_rls('attachments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON attachments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON attachments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON attachments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
