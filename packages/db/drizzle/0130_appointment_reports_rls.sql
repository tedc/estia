-- RLS, grants and guards for the reports of the appointments (0129): submitted, reviewed once,
-- paid once after an approval, cancelled once before the review.
SELECT registro_enable_tenant_rls('appointment_reports'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON appointment_reports TO registro_app;--> statement-breakpoint
GRANT UPDATE (reviewed_by, reviewed_at, approved_cents, review_note, paid_on, paid_by,
  payment_reference, cancelled_at, cancelled_by, cancellation_reason)
  ON appointment_reports TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON appointment_reports FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

CREATE FUNCTION registro_guard_appointment_report() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'report cancelled' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.reviewed_at, NEW.reviewed_by, NEW.approved_cents, NEW.review_note)
     IS DISTINCT FROM (OLD.reviewed_at, OLD.reviewed_by, OLD.approved_cents, OLD.review_note)
     AND OLD.reviewed_at IS NOT NULL THEN
    RAISE EXCEPTION 'report already reviewed' USING ERRCODE = 'check_violation';
  END IF;
  IF (NEW.paid_on, NEW.paid_by, NEW.payment_reference)
     IS DISTINCT FROM (OLD.paid_on, OLD.paid_by, OLD.payment_reference)
     AND OLD.paid_on IS NOT NULL THEN
    RAISE EXCEPTION 'report already paid' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.cancelled_at IS NOT NULL AND OLD.reviewed_at IS NOT NULL THEN
    RAISE EXCEPTION 'report already reviewed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_appointment_report BEFORE UPDATE ON appointment_reports
FOR EACH ROW EXECUTE FUNCTION registro_guard_appointment_report();
