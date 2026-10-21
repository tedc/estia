-- RLS, grants and act protection for the certification of competences (0069).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['competence_models', 'competence_certificates']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON competence_models, competence_certificates TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON competence_models, competence_certificates TO registro_app;--> statement-breakpoint
GRANT UPDATE (issued_at, issued_by) ON competence_certificates TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON competence_models FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON competence_certificates FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

CREATE FUNCTION registro_guard_certificate_issue() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.issued_at IS NOT NULL THEN
    RAISE EXCEPTION 'certificate already issued' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_certificate_issue BEFORE UPDATE OF issued_at, issued_by ON competence_certificates
FOR EACH ROW EXECUTE FUNCTION registro_guard_certificate_issue();
