-- RLS, grants and act protection for recovery and enrichment courses (0043).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['support_courses', 'support_enrollments', 'support_sessions', 'support_attendance']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON support_courses, support_enrollments, support_sessions, support_attendance
TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON support_courses, support_enrollments, support_sessions TO registro_app;--> statement-breakpoint
GRANT UPDATE (outcome, outcome_note, outcome_by, outcome_at) ON support_enrollments TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['support_courses', 'support_enrollments', 'support_sessions'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- The outcome of a course is written once.
CREATE FUNCTION registro_guard_support_outcome() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.outcome IS NOT NULL THEN
    RAISE EXCEPTION 'outcome already recorded' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_support_outcome BEFORE UPDATE OF outcome, outcome_note, outcome_by, outcome_at
ON support_enrollments FOR EACH ROW EXECUTE FUNCTION registro_guard_support_outcome();
