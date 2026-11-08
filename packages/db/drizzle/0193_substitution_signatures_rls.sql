-- RLS, grants and guards for substitutions between paper and register (SUB-7, 0192): a paper
-- mark is written once and only cancelled, with a reason; the day's sheet is written once and
-- never changed (its scanned paper is an attachment). The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('substitution_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON substitution_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON substitution_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON substitution_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('substitution_sheets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON substitution_sheets TO registro_app;--> statement-breakpoint
GRANT UPDATE (substitution_acknowledgement, substitution_lesson_signature) ON schools TO registro_app;
