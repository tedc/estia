-- RLS, grants and act protection for the core model (0002). Rules: docs/rules/database.md.

-- One policy shape for every tenant-scoped table: rows of the school set by withTenant().
CREATE FUNCTION registro_enable_tenant_rls(target regclass) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
  EXECUTE format(
    'CREATE POLICY own_school ON %s FOR ALL TO registro_app '
    'USING (school_id = current_setting(''app.school_id'', true)) '
    'WITH CHECK (school_id = current_setting(''app.school_id'', true))',
    target);
END;
$$;--> statement-breakpoint

SELECT registro_enable_tenant_rls(t::regclass) FROM unnest(ARRAY[
  'campuses', 'school_years', 'periods', 'courses', 'class_groups', 'study_groups',
  'study_group_members', 'subjects', 'teachings', 'memberships', 'students', 'enrollments',
  'guardianships', 'lessons', 'lesson_signatures', 'grades', 'attendance_events',
  'justifications', 'notes', 'note_students'
]) AS t;--> statement-breakpoint

-- School structure and people: managed data, never deleted (records end with dates).
GRANT SELECT, INSERT, UPDATE ON
  campuses, school_years, periods, courses, class_groups, study_groups, subjects, teachings,
  memberships, students, enrollments, guardianships
TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON study_group_members TO registro_app;--> statement-breakpoint

-- Register acts: insert, read, and cancel. No DELETE, no UPDATE of the content.
GRANT SELECT, INSERT ON lessons, lesson_signatures, grades, attendance_events, justifications, notes
TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON lessons, lesson_signatures, grades, attendance_events, justifications, notes
TO registro_app;--> statement-breakpoint
GRANT UPDATE (accepted_by, accepted_at) ON justifications TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON note_students TO registro_app;--> statement-breakpoint

-- A cancellation happens once, with author and reason, and cannot be undone or rewritten.
CREATE FUNCTION registro_guard_cancellation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'register entry already cancelled' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.cancelled_at IS NOT NULL
     AND (NEW.cancelled_by IS NULL OR coalesce(btrim(NEW.cancellation_reason), '') = '') THEN
    RAISE EXCEPTION 'cancellation requires author and reason' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.cancelled_at IS NULL
     AND (NEW.cancelled_by IS NOT NULL OR NEW.cancellation_reason IS NOT NULL) THEN
    RAISE EXCEPTION 'cancellation fields set without cancelled_at' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lessons', 'lesson_signatures', 'grades', 'attendance_events', 'justifications', 'notes'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- A justification is accepted once, by someone.
CREATE FUNCTION registro_guard_acceptance() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'justification already accepted' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.accepted_at IS NULL) <> (NEW.accepted_by IS NULL) THEN
    RAISE EXCEPTION 'acceptance requires both author and time' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_acceptance BEFORE UPDATE OF accepted_by, accepted_at ON justifications
FOR EACH ROW EXECUTE FUNCTION registro_guard_acceptance();--> statement-breakpoint

-- Users are global. The application sees a user only through a membership of the current
-- school (memberships is itself under RLS), and may create users when inviting.
ALTER TABLE users ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE users FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE (display_name) ON users TO registro_app;--> statement-breakpoint
CREATE POLICY users_in_current_school ON users FOR SELECT TO registro_app
  USING (EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id));--> statement-breakpoint
CREATE POLICY users_insert ON users FOR INSERT TO registro_app WITH CHECK (true);--> statement-breakpoint
CREATE POLICY users_update_in_current_school ON users FOR UPDATE TO registro_app
  USING (EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id));
