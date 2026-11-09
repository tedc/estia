SELECT registro_enable_tenant_rls('consent_paper_answers'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON consent_paper_answers TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON consent_paper_answers TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON consent_paper_answers FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('trip_companion_commitments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON trip_companion_commitments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON trip_companion_commitments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON trip_companion_commitments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('trip_companion_paper_commitments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON trip_companion_paper_commitments TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON trip_companion_paper_commitments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON trip_companion_paper_commitments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (consent_answer_channel, trip_companion_commitment, trip_approval_needs_commitment) ON schools TO registro_app;
