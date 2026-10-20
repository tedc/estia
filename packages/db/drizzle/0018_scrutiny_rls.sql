-- RLS, grants and freezing for scrutini (0017). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['scrutinies', 'scrutiny_grades', 'scrutiny_students']) AS t;--> statement-breakpoint

-- Never deleted. While open, only proposals, behaviour, averages and credits change.
GRANT SELECT, INSERT ON scrutinies, scrutiny_grades, scrutiny_students TO registro_app;--> statement-breakpoint
GRANT UPDATE (closed_at, closed_by) ON scrutinies TO registro_app;--> statement-breakpoint
GRANT UPDATE (proposed_grade, updated_by, updated_at) ON scrutiny_grades TO registro_app;--> statement-breakpoint
GRANT UPDATE (behaviour_grade, final_average, credit, updated_by, updated_at)
ON scrutiny_students TO registro_app;--> statement-breakpoint

-- Closing is the act: once, by someone, and never reopened.
CREATE FUNCTION registro_guard_scrutiny_close() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'scrutiny already closed' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.closed_at IS NULL) <> (NEW.closed_by IS NULL) THEN
    RAISE EXCEPTION 'closing requires both author and time' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_scrutiny_close BEFORE UPDATE OF closed_at, closed_by ON scrutinies
FOR EACH ROW EXECUTE FUNCTION registro_guard_scrutiny_close();--> statement-breakpoint

-- A closed scrutinio is frozen: no new rows, no changes in its grades and students.
CREATE FUNCTION registro_guard_scrutiny_open() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM scrutinies WHERE id = NEW.scrutiny_id AND closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'scrutiny closed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_scrutiny_open BEFORE INSERT OR UPDATE ON scrutiny_grades
FOR EACH ROW EXECUTE FUNCTION registro_guard_scrutiny_open();--> statement-breakpoint
CREATE TRIGGER guard_scrutiny_open BEFORE INSERT OR UPDATE ON scrutiny_students
FOR EACH ROW EXECUTE FUNCTION registro_guard_scrutiny_open();
