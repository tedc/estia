-- RLS, grants and guards of the class register on paper (HYB-11): a paper signature and a roll
-- call are written once and only cancelled, with a reason; the day's sheet is written once and
-- never changed (its scan is an attachment). The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('lesson_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON lesson_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON lesson_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON lesson_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('class_day_sheets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON class_day_sheets TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('evacuation_roll_calls'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON evacuation_roll_calls TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON evacuation_roll_calls TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON evacuation_roll_calls FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (lesson_signature_channel, evacuation_roll_call_channel) ON schools TO registro_app;
