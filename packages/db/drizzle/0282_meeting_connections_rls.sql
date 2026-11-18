-- Separate evidence, never a roll call: normalized entries are append-only; reports can only
-- be cancelled once, with author, time and reason. No raw CSV is stored.
SELECT registro_enable_tenant_rls('meeting_connection_reports'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('meeting_connection_entries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_connection_reports, meeting_connection_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON meeting_connection_reports TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON meeting_connection_reports FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
