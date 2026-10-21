-- RLS, grants and guards for the protocol register and the titolario (0078).
SELECT registro_enable_tenant_rls('protocol_classes'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('protocol_entries'::regclass);--> statement-breakpoint

-- A class of the titolario is added, then only retired.
GRANT SELECT, INSERT ON protocol_classes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON protocol_classes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON protocol_classes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- An entry is never changed after registration (DPR 445/2000, art. 53): only annulled, once,
-- with reason, author and authorisation; the authorisation follows the cancellation guard too.
GRANT SELECT, INSERT ON protocol_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason, cancellation_authorization)
  ON protocol_entries TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason,
  cancellation_authorization
ON protocol_entries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Gapless: an entry takes exactly the next number of its school and year. Concurrent inserts
-- that read the same maximum collide on protocol_entries_number_unique.
CREATE FUNCTION registro_guard_protocol_number() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.number <> coalesce((SELECT max(e.number) FROM protocol_entries e
                             WHERE e.school_id = NEW.school_id AND e.year = NEW.year), 0) + 1 THEN
    RAISE EXCEPTION 'protocol number out of sequence' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_protocol_number BEFORE INSERT ON protocol_entries
FOR EACH ROW EXECUTE FUNCTION registro_guard_protocol_number();--> statement-breakpoint

-- The file attached to an entry is its registered document: same fingerprint, entry standing.
-- It is not withdrawn: the register keeps what it registered.
CREATE FUNCTION registro_guard_protocol_document() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_kind::text <> 'protocol_entry' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'a registered document is not withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM protocol_entries e
                 WHERE e.id = NEW.owner_id AND e.school_id = NEW.school_id
                   AND e.cancelled_at IS NULL AND e.document_sha256 = NEW.sha256) THEN
    RAISE EXCEPTION 'not the registered document' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_protocol_document BEFORE INSERT OR UPDATE ON attachments
FOR EACH ROW EXECUTE FUNCTION registro_guard_protocol_document();
