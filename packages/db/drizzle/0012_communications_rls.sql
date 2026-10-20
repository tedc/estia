-- RLS, grants and protections for communications (0011). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['communications', 'communication_recipients']) AS t;--> statement-breakpoint

-- Published once, never edited or deleted; withdrawn once, with author and reason.
GRANT SELECT, INSERT ON communications, communication_recipients TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON communications TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON communications FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A read receipt (presa visione) is recorded once and cannot be withdrawn or moved.
GRANT UPDATE (read_at) ON communication_recipients TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_read_receipt() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.read_at IS NOT NULL THEN
    RAISE EXCEPTION 'communication already read' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.read_at IS NULL THEN
    RAISE EXCEPTION 'read receipt requires a time' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_read_receipt BEFORE UPDATE OF read_at ON communication_recipients
FOR EACH ROW EXECUTE FUNCTION registro_guard_read_receipt();
