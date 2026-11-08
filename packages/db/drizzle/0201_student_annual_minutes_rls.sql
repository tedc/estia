-- RLS, grants and guards for a student's own monte ore (0200, TT-2): an act, inserted and only
-- cancelled (a change is a new row). The school's choice of the reasons it admits and whether the
-- act is required are columns of schools.
SELECT registro_enable_tenant_rls('student_annual_minutes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_annual_minutes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_annual_minutes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_annual_minutes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (personal_minutes_reasons, personal_minutes_reference_required) ON schools TO registro_app;
