-- RLS, grants and protections for the weekly timetable (0015). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('timetable_entries');--> statement-breakpoint

-- Managed data with history: entries are added and ended, never edited or deleted.
GRANT SELECT, INSERT ON timetable_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (valid_to) ON timetable_entries TO registro_app;--> statement-breakpoint

-- An entry can only end earlier: what was the timetable on a past day must not change.
CREATE FUNCTION registro_guard_timetable_end() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.valid_to IS NULL OR (OLD.valid_to IS NOT NULL AND NEW.valid_to > OLD.valid_to) THEN
    RAISE EXCEPTION 'timetable entry can only end earlier' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_timetable_end BEFORE UPDATE OF valid_to ON timetable_entries
FOR EACH ROW EXECUTE FUNCTION registro_guard_timetable_end();
