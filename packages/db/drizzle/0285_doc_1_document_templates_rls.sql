-- RLS, grants and act protection for the school document templates (DOC-1, 0284).
-- A template is retired once, with author, time and reason, never deleted; its versions are only
-- added: no UPDATE and no DELETE on either table for the application role.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['document_templates', 'document_template_versions']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON document_templates, document_template_versions TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON document_templates TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON document_templates FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A retired template takes no new version: the school makes a new template instead.
-- FOR SHARE locks the template row, so a retirement running at the same time either waits for this
-- version or is seen here: a version cannot slip in next to a concurrent retirement.
CREATE FUNCTION registro_guard_template_version() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE retired timestamptz;
BEGIN
  SELECT cancelled_at INTO retired FROM document_templates
  WHERE school_id = NEW.school_id AND id = NEW.template_id
  FOR SHARE;
  IF retired IS NOT NULL THEN
    RAISE EXCEPTION 'document template retired' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_template_version BEFORE INSERT ON document_template_versions
FOR EACH ROW EXECUTE FUNCTION registro_guard_template_version();
