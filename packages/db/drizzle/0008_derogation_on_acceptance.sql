-- A derogation (DPR 122/2009, art. 14, c. 7) is decided when the justification is accepted, in
-- the same act, and cannot change afterwards.
GRANT UPDATE (counts_as_derogation) ON justifications TO registro_app;--> statement-breakpoint

CREATE OR REPLACE FUNCTION registro_guard_acceptance() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.accepted_at IS NOT NULL THEN
    RAISE EXCEPTION 'justification already accepted' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.accepted_at IS NULL) <> (NEW.accepted_by IS NULL) THEN
    RAISE EXCEPTION 'acceptance requires both author and time' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.accepted_at IS NULL AND NEW.counts_as_derogation IS DISTINCT FROM OLD.counts_as_derogation THEN
    RAISE EXCEPTION 'derogation is decided when accepting' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'justification cancelled' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER guard_acceptance ON justifications;--> statement-breakpoint
CREATE TRIGGER guard_acceptance BEFORE UPDATE OF accepted_by, accepted_at, counts_as_derogation ON justifications
FOR EACH ROW EXECUTE FUNCTION registro_guard_acceptance();
