-- RLS, grants and guards for the fascicoli (0108): opened, closed once; entries added, links annulled.
SELECT registro_enable_tenant_rls('protocol_files'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('protocol_file_entries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_files TO registro_app;--> statement-breakpoint
GRANT UPDATE (closed_at, closed_by) ON protocol_files TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_file_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON protocol_file_entries TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON protocol_file_entries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- A fascicolo is closed once; a closed one takes no new entry.
CREATE FUNCTION registro_guard_protocol_file() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'protocol_files' THEN
    IF OLD.closed_at IS NOT NULL THEN
      RAISE EXCEPTION 'the fascicolo is closed' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM protocol_files f WHERE f.id = NEW.file_id AND f.closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'the fascicolo is closed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_protocol_file BEFORE UPDATE ON protocol_files
FOR EACH ROW EXECUTE FUNCTION registro_guard_protocol_file();--> statement-breakpoint
CREATE TRIGGER guard_protocol_file_entry BEFORE INSERT ON protocol_file_entries
FOR EACH ROW EXECUTE FUNCTION registro_guard_protocol_file();
