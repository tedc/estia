-- Grants and act protection for the documents filled from a template (DOC-3, 0305). The table
-- already has RLS (0060). A document is cancelled once, with author, time and reason, while it is
-- not approved (the trigger of 0060 refuses any change of an approved one); a cancelled document
-- takes no change of state and no new version; a document is never born from a retired template.
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON school_documents TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON school_documents FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

CREATE FUNCTION registro_guard_document_cancelled() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'school_documents' THEN
    IF OLD.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'document cancelled' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM school_documents
             WHERE school_id = NEW.school_id AND id = NEW.document_id AND cancelled_at IS NOT NULL) THEN
    RAISE EXCEPTION 'document cancelled' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_document_cancelled BEFORE UPDATE ON school_documents
FOR EACH ROW EXECUTE FUNCTION registro_guard_document_cancelled();--> statement-breakpoint
CREATE TRIGGER guard_document_version_cancelled BEFORE INSERT ON document_versions
FOR EACH ROW EXECUTE FUNCTION registro_guard_document_cancelled();--> statement-breakpoint

-- FOR SHARE: a retirement running at the same time waits for this document or is seen here.
CREATE FUNCTION registro_guard_document_template() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE retired timestamptz;
BEGIN
  IF NEW.template_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT cancelled_at INTO retired FROM document_templates
  WHERE school_id = NEW.school_id AND id = NEW.template_id
  FOR SHARE;
  IF retired IS NOT NULL THEN
    RAISE EXCEPTION 'document template retired' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_document_template BEFORE INSERT ON school_documents
FOR EACH ROW EXECUTE FUNCTION registro_guard_document_template();
--> statement-breakpoint

-- A cancelled document takes no new file and no file is withdrawn from it: the API refuses it
-- too, this is the same rule for any other client of the database.
CREATE FUNCTION registro_guard_cancelled_document_files() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_kind::text = 'school_document' AND EXISTS (
       SELECT 1 FROM school_documents d
       WHERE d.id = NEW.owner_id AND d.school_id = NEW.school_id AND d.cancelled_at IS NOT NULL)
  THEN
    RAISE EXCEPTION 'document cancelled' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_cancelled_document_files BEFORE INSERT OR UPDATE ON attachments
FOR EACH ROW EXECUTE FUNCTION registro_guard_cancelled_document_files();
