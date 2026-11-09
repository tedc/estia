-- RLS, grants and guards for collegial acts between paper and register (HYB-7): a signature in
-- the register is written once and never changed; a paper record is written once and only
-- cancelled, with a reason. How an attendance was taken is one more column of meeting_attendance
-- (frozen with the minutes by guard_attendance_open of 0062). The school's choice: four columns
-- of schools.
SELECT registro_enable_tenant_rls('meeting_minutes_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('meeting_minutes_paper_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_minutes_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_minutes_paper_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_board_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_board_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_minutes_signatures, scrutiny_minutes_signatures,
  scrutiny_board_signatures TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_minutes_paper_signatures, scrutiny_minutes_paper_signatures,
  scrutiny_board_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON meeting_minutes_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON scrutiny_minutes_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON scrutiny_board_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON meeting_minutes_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON scrutiny_minutes_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON scrutiny_board_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (source) ON meeting_attendance TO registro_app;--> statement-breakpoint
GRANT UPDATE (body_attendance_channel, body_minutes_channel, scrutiny_board_channel,
  scrutiny_board_teachers_sign) ON schools TO registro_app;
