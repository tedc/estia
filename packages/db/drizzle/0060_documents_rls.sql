-- RLS, grants and guards for teacher and class-council documents (0059).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['school_documents', 'document_versions']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON school_documents, document_versions TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, submitted_at, submitted_by, approved_at, approved_by, return_reason)
ON school_documents TO registro_app;--> statement-breakpoint

-- An approved document is final: no change of state, no new version.
CREATE FUNCTION registro_guard_document_approved() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'school_documents' THEN
    IF OLD.status = 'approved' THEN
      RAISE EXCEPTION 'document approved' USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM school_documents WHERE id = NEW.document_id AND status <> 'draft') THEN
    RAISE EXCEPTION 'document not a draft' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_document_approved BEFORE UPDATE ON school_documents
FOR EACH ROW EXECUTE FUNCTION registro_guard_document_approved();--> statement-breakpoint
CREATE TRIGGER guard_document_draft BEFORE INSERT ON document_versions
FOR EACH ROW EXECUTE FUNCTION registro_guard_document_approved();
