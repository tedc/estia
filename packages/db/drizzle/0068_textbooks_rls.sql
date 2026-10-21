-- RLS, grants and guards for textbook adoptions (0067).
SELECT registro_enable_tenant_rls('textbook_adoptions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON textbook_adoptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decided_on, decision_reference, decided_by, decided_at,
  cancelled_at, cancelled_by, cancellation_reason) ON textbook_adoptions TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON textbook_adoptions FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Decided once: a decision is not changed, and a decided adoption is not withdrawn.
CREATE FUNCTION registro_guard_adoption_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'proposed' THEN
    RAISE EXCEPTION 'adoption already decided' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_adoption_decision BEFORE UPDATE ON textbook_adoptions
FOR EACH ROW EXECUTE FUNCTION registro_guard_adoption_decision();
