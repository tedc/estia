-- REG-3: the topic of a lesson is corrected by who signed it, within the school's window
-- (schools.topic_correction_days, 0 = the day of the lesson). The text replaced stays in
-- lesson_topic_revisions, insert-only: no UPDATE, no DELETE. lessons gets UPDATE on topic only.
SELECT registro_enable_tenant_rls('lesson_topic_revisions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON lesson_topic_revisions TO registro_app;--> statement-breakpoint
GRANT UPDATE (topic) ON lessons TO registro_app;--> statement-breakpoint
GRANT UPDATE (topic_correction_days) ON schools TO registro_app;--> statement-breakpoint
-- A topic changes only with its previous text kept in the same transaction (revised_at = now(),
-- the start of the transaction), and never on a cancelled lesson.
CREATE FUNCTION registro_guard_topic_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'lesson cancelled: its topic is not corrected' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM lesson_topic_revisions r
    WHERE r.school_id = OLD.school_id AND r.lesson_id = OLD.id
      AND r.previous_topic = OLD.topic AND r.revised_at = now()
  ) THEN
    RAISE EXCEPTION 'topic changed without keeping the previous topic' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_topic_revision BEFORE UPDATE OF topic ON lessons
FOR EACH ROW WHEN (OLD.topic IS DISTINCT FROM NEW.topic)
EXECUTE FUNCTION registro_guard_topic_revision();
