-- RLS and grants for the declarations of not using the recovery course (REC-2, 0202): an act,
-- inserted and read, cancelled once with a reason, never edited nor deleted. The school's rules
-- are two columns of schools, changed by the presidenza.
SELECT registro_enable_tenant_rls('recovery_opt_outs'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON recovery_opt_outs TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON recovery_opt_outs TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON recovery_opt_outs FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (recovery_opt_out_by_adult_student, recovery_opt_out_deadline_days) ON schools TO registro_app;
