-- RLS, grants and guards for outcomes, debts, recovery and minutes of the scrutini (0040).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['scrutiny_debts', 'recovery_results', 'deferred_outcomes', 'scrutiny_minutes']) AS t;--> statement-breakpoint

-- The outcome is decided while the scrutinio is open (guard_scrutiny_open of 0018 freezes it).
GRANT UPDATE (outcome, outcome_motivation) ON scrutiny_students TO registro_app;--> statement-breakpoint

-- Debts change with the outcome while the scrutinio is open, never after.
GRANT SELECT, INSERT, DELETE ON scrutiny_debts TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_scrutiny_debt_open() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE target text;
BEGIN
  target := CASE WHEN TG_OP = 'DELETE' THEN OLD.scrutiny_id ELSE NEW.scrutiny_id END;
  IF EXISTS (SELECT 1 FROM scrutinies WHERE id = target AND closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'scrutiny closed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_scrutiny_open BEFORE INSERT OR UPDATE OR DELETE ON scrutiny_debts
FOR EACH ROW EXECUTE FUNCTION registro_guard_scrutiny_debt_open();--> statement-breakpoint

-- Recovery results and deferred outcomes are acts: insert, read, cancel once.
GRANT SELECT, INSERT ON recovery_results, deferred_outcomes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON recovery_results, deferred_outcomes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON recovery_results FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON deferred_outcomes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Minutes: versions are only added; one is approved once, then no more versions.
GRANT SELECT, INSERT ON scrutiny_minutes TO registro_app;--> statement-breakpoint
GRANT UPDATE (approved_at, approved_by) ON scrutiny_minutes TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_minutes_approval() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.approved_at IS NOT NULL THEN
    RAISE EXCEPTION 'minutes already approved' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.approved_at IS NULL OR NEW.approved_by IS NULL THEN
    RAISE EXCEPTION 'approval requires author and time' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_minutes_approval BEFORE UPDATE OF approved_at, approved_by ON scrutiny_minutes
FOR EACH ROW EXECUTE FUNCTION registro_guard_minutes_approval();--> statement-breakpoint
CREATE FUNCTION registro_guard_scrutiny_minutes_open() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM scrutiny_minutes
             WHERE scrutiny_id = NEW.scrutiny_id AND approved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'minutes already approved' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_minutes_open BEFORE INSERT ON scrutiny_minutes
FOR EACH ROW EXECUTE FUNCTION registro_guard_scrutiny_minutes_open();
