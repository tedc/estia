-- RLS, grants and guards for the appeals (0102): filed, decided once, or withdrawn before.
SELECT registro_enable_tenant_rls('disciplinary_appeals'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON disciplinary_appeals TO registro_app;--> statement-breakpoint
GRANT UPDATE (outcome, decided_on, decided_by, decision_reason, cancelled_at, cancelled_by,
  cancellation_reason) ON disciplinary_appeals TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON disciplinary_appeals FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- One standing appeal per measure; a decision is taken once and never changed, and a decided
-- appeal is not withdrawn.
CREATE UNIQUE INDEX disciplinary_appeals_standing_unique ON disciplinary_appeals (measure_id)
  WHERE cancelled_at IS NULL;--> statement-breakpoint
CREATE FUNCTION registro_guard_appeal_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.outcome IS NOT NULL AND (NEW.outcome IS DISTINCT FROM OLD.outcome
      OR NEW.decided_on IS DISTINCT FROM OLD.decided_on
      OR NEW.decision_reason IS DISTINCT FROM OLD.decision_reason
      OR NEW.cancelled_at IS NOT NULL) THEN
    RAISE EXCEPTION 'the appeal is decided: the decision stands' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL AND NEW.outcome IS NOT NULL THEN
    RAISE EXCEPTION 'the appeal was withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_appeal_decision BEFORE UPDATE ON disciplinary_appeals
FOR EACH ROW EXECUTE FUNCTION registro_guard_appeal_decision();
