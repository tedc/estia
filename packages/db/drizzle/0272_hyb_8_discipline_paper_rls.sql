-- RLS, grants and guards for discipline between paper and register (HYB-8): notices taken in the
-- register are written once and never changed; receipts and «visti» on paper are cancelled with a
-- reason, never deleted. The school's choice is four columns of schools.
SELECT registro_enable_tenant_rls('disciplinary_measure_views'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON disciplinary_measure_views TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('note_views'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_views TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('disciplinary_measure_deliveries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON disciplinary_measure_deliveries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON disciplinary_measure_deliveries TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON disciplinary_measure_deliveries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('note_paper_acknowledgements'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_paper_acknowledgements TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON note_paper_acknowledgements TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON note_paper_acknowledgements FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (discipline_measure_notice, discipline_appeal, note_acknowledgement, note_acknowledgement_scope) ON schools TO registro_app;
