-- RLS, grants and guards for circulars (0072): drafts, numbering, adhesions.
SELECT registro_enable_tenant_rls('communication_adhesions'::regclass);--> statement-breakpoint

-- Adhesions are added, never edited or deleted: the latest answer of a person counts.
GRANT SELECT, INSERT ON communication_adhesions TO registro_app;--> statement-breakpoint

-- A draft is signed and published once: number, year, signer and deadlines are set then and
-- never again. Its text stays as drafted (title, body and audience have no UPDATE grant).
GRANT UPDATE (status, school_year_id, number, published_at, published_by, ack_due_on,
  adhesion_due_on) ON communications TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_circular_publication() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'draft' THEN
    RAISE EXCEPTION 'communication already published' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'draft discarded' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status <> 'published' OR NEW.number IS NULL THEN
    RAISE EXCEPTION 'a circular is published with its number' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_circular_publication BEFORE UPDATE OF status, school_year_id, number,
  published_at, published_by, ack_due_on, adhesion_due_on
ON communications FOR EACH ROW EXECUTE FUNCTION registro_guard_circular_publication();--> statement-breakpoint

-- A draft has no recipients: they are resolved when it is published.
CREATE FUNCTION registro_guard_draft_recipients() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM communications c
             WHERE c.id = NEW.communication_id AND c.status = 'draft') THEN
    RAISE EXCEPTION 'a draft has no recipients' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_draft_recipients BEFORE INSERT ON communication_recipients
FOR EACH ROW EXECUTE FUNCTION registro_guard_draft_recipients();
