-- The tabellone published to the families (SCR-3): a fact on the scrutinio, who and when, once,
-- after closing (check scrutinies_published_check); never withdrawn nor rewritten.
GRANT UPDATE (published_at, published_by) ON scrutinies TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_tabellone_publish() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'tabellone already published' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_tabellone_publish BEFORE UPDATE OF published_at, published_by ON scrutinies
FOR EACH ROW EXECUTE FUNCTION registro_guard_tabellone_publish();--> statement-breakpoint
-- The school's choices on the tabellone: changed by the presidenza
-- (POST /school/tabellone-settings), every change in audit_log.
GRANT UPDATE (tabellone_suspension, tabellone_visible_days) ON schools TO registro_app;
