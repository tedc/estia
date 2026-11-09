-- The refund of a paid notice (PAG-6): an act on the notice, once, with reason, author and day;
-- the payment stays as the partner reported it (check payment_notices_refund_check).
GRANT UPDATE (refunded_at, refunded_on, refunded_by, refund_reason, refund_amount_cents,
  refund_reference) ON payment_notices TO registro_app;--> statement-breakpoint
-- Paid once; a paid notice changes only to record its refund, once, and nothing else with it; a
-- refunded or cancelled notice does not change.
CREATE OR REPLACE FUNCTION registro_guard_payment_notice() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.refunded_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice already refunded' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice cancelled' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.paid_at IS NOT NULL AND (
    NEW.refunded_at IS NULL
    OR (NEW.paid_at, NEW.payment_reference, NEW.payment_recorded_at,
        NEW.cancelled_at, NEW.cancelled_by, NEW.cancellation_reason)
       IS DISTINCT FROM
       (OLD.paid_at, OLD.payment_reference, OLD.payment_recorded_at,
        OLD.cancelled_at, OLD.cancelled_by, OLD.cancellation_reason)
  ) THEN
    RAISE EXCEPTION 'payment notice already paid' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
-- The school's choices on refunds: changed by the presidenza (POST /school/refund-settings),
-- every change in audit_log.
GRANT UPDATE (refund_partial_allowed, refund_reference_required) ON schools TO registro_app;
