-- RLS and grants for school–family messages (0053).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['conversations', 'messages', 'message_reads', 'message_reports']) AS t;--> statement-breakpoint

-- Messages are written once: no UPDATE, no DELETE.
GRANT SELECT, INSERT ON conversations, messages, message_reads, message_reports TO registro_app;--> statement-breakpoint
GRANT UPDATE (handled_at, handled_by, outcome) ON message_reports TO registro_app;--> statement-breakpoint
GRANT UPDATE (messaging_weekdays, messaging_from, messaging_to) ON schools TO registro_app;--> statement-breakpoint

CREATE FUNCTION registro_guard_report_handled() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.handled_at IS NOT NULL THEN
    RAISE EXCEPTION 'report already handled' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_report_handled BEFORE UPDATE OF handled_at, handled_by, outcome
ON message_reports FOR EACH ROW EXECUTE FUNCTION registro_guard_report_handled();
