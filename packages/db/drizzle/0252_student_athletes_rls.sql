-- RLS and grants for the student-athletes of high level (PLAN-8): a recognition is an act, added
-- and annulled once with a reason, never changed or deleted. The sporting motive of a
-- justification is written with it (INSERT is already granted on justifications).
SELECT registro_enable_tenant_rls('student_athletes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_athletes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_athletes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_athletes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (sport_levels, sport_motive_requires_athlete, derogation_motives) ON schools TO registro_app;
