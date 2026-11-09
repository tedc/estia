-- RLS, grants and guards for the acts of the family between paper and register (HYB-5, 0265): a
-- request is written once, decided once and withdrawn with a reason while it waits; never deleted.
-- The school's choice is four columns of schools. pickup_delegations and attendance_events already
-- have INSERT on the whole table (0046, 0001): their new columns need no other grant.
SELECT registro_enable_tenant_rls('standing_permission_requests'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON standing_permission_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision, decided_by, decided_at, decision_note, standing_permission_id,
  cancelled_at, cancelled_by, cancellation_reason) ON standing_permission_requests TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON standing_permission_requests FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('early_exit_requests'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON early_exit_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (decision, decided_by, decided_at, decision_note,
  cancelled_at, cancelled_by, cancellation_reason) ON early_exit_requests TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON early_exit_requests FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A request is decided once, and only while it waits: a decision is never rewritten, a withdrawn
-- request is never decided, a decided one is never withdrawn (the permission is cancelled instead).
CREATE FUNCTION registro_guard_family_request_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.decision IS NOT NULL THEN
    RAISE EXCEPTION 'family request already decided' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL AND NEW.decision IS NOT NULL THEN
    RAISE EXCEPTION 'family request withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_family_request_decision BEFORE UPDATE ON standing_permission_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_family_request_decision();--> statement-breakpoint
CREATE TRIGGER guard_family_request_decision BEFORE UPDATE ON early_exit_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_family_request_decision();--> statement-breakpoint

GRANT UPDATE (pickup_delegation_channel, standing_permission_channel, early_exit_channel,
  early_exit_deciders) ON schools TO registro_app;
