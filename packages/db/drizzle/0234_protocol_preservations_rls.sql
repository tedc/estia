-- PROT-1: one delivery of the daily register per school and day. Never deleted; the app updates
-- only the outcome (and, on a retry, the fingerprint and count of the register sent again). The
-- school's way of preserving is a column of schools, changed by the presidenza or the DSGA.
SELECT registro_enable_tenant_rls('protocol_preservations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_preservations TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, sha256, entry_count, channel, package_id, failure_reason, attempts,
  last_attempt_at, sent_at) ON protocol_preservations TO registro_app;--> statement-breakpoint
GRANT UPDATE (preservation_mode, preservation_sends_empty_days, preservation_deadline_days,
  preservation_working_saturday) ON schools TO registro_app;--> statement-breakpoint

-- A delivery sent to preservation is an act: once sent, nothing of it changes again (a late
-- answer of the conservatore or a second retry never rewrites its package, date or fingerprint).
CREATE FUNCTION registro_guard_preservation_sent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'sent' THEN
    RAISE EXCEPTION 'protocol_preservation_sent: delivery % is already sent', OLD.id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER guard_preservation_sent BEFORE UPDATE ON protocol_preservations
FOR EACH ROW EXECUTE FUNCTION registro_guard_preservation_sent();
