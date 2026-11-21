-- RLS, grants and guard of the accessibility reports (A11Y-16, 0302). A report is never deleted
-- nor rewritten: the app inserts it and writes the answer once (who, when, what); a second answer
-- is refused by the trigger. The school's statement and contact are two columns of schools.
SELECT registro_enable_tenant_rls('accessibility_reports'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON accessibility_reports TO registro_app;--> statement-breakpoint
GRANT UPDATE (answer, answered_at, answered_by) ON accessibility_reports TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_accessibility_answer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.answered_at IS NOT NULL THEN
    RAISE EXCEPTION 'accessibility_report_already_answered' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_answer BEFORE UPDATE OF answer, answered_at, answered_by
ON accessibility_reports FOR EACH ROW EXECUTE FUNCTION registro_guard_accessibility_answer();--> statement-breakpoint
GRANT UPDATE (accessibility_statement_url, accessibility_contact_email) ON schools TO registro_app;
