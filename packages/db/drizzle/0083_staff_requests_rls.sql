-- RLS, grants and guards for the requests of the personnel desk (0082).
SELECT registro_enable_tenant_rls('staff_requests'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decided_by, decided_at, decision_reason, decision_protocol_entry_id,
  staff_absence_id, hour_bank_entry_id, cancelled_at, cancelled_by, cancellation_reason)
  ON staff_requests TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_requests FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Decided once, withdrawn only while pending: after a decision, a recording or a withdrawal the
-- request does not change.
CREATE FUNCTION registro_guard_staff_request() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'staff request already decided' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'staff request withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_staff_request BEFORE UPDATE ON staff_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_staff_request();
