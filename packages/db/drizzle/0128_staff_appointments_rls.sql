-- RLS, grants and guards for the appointments (0127): issued, answered once, cancelled once.
SELECT registro_enable_tenant_rls('staff_appointments'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_appointments TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, answered_at, decline_reason, staff_assignment_id, cancelled_at, cancelled_by,
  cancellation_reason) ON staff_appointments TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON staff_appointments FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- The answer is given once, and never to a cancelled appointment.
CREATE FUNCTION registro_guard_staff_appointment() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status OR NEW.answered_at IS DISTINCT FROM OLD.answered_at
     OR NEW.decline_reason IS DISTINCT FROM OLD.decline_reason
     OR NEW.staff_assignment_id IS DISTINCT FROM OLD.staff_assignment_id THEN
    IF OLD.status <> 'issued' THEN
      RAISE EXCEPTION 'appointment already answered' USING ERRCODE = 'check_violation';
    END IF;
    IF OLD.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'appointment cancelled' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_staff_appointment BEFORE UPDATE ON staff_appointments
FOR EACH ROW EXECUTE FUNCTION registro_guard_staff_appointment();
