-- RLS, grants and guards for pagoPA payment notices (0084).
SELECT registro_enable_tenant_rls('payment_notices'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON payment_notices TO registro_app;--> statement-breakpoint
GRANT UPDATE (paid_at, payment_reference, payment_recorded_at,
  cancelled_at, cancelled_by, cancellation_reason) ON payment_notices TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON payment_notices FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Paid once, and a paid or cancelled notice does not change: a payment is not undone (a refund
-- is another act), a cancelled notice is not paid.
CREATE FUNCTION registro_guard_payment_notice() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.paid_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice already paid' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'payment notice cancelled' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_payment_notice BEFORE UPDATE ON payment_notices
FOR EACH ROW EXECUTE FUNCTION registro_guard_payment_notice();
