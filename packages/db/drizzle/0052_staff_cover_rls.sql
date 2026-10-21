-- RLS, grants and act protection for staff absences, availability and the hour bank (0051).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['staff_absences', 'staff_availability', 'hour_bank_entries']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON staff_absences, staff_availability, hour_bank_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON staff_absences, staff_availability, hour_bank_entries TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['staff_absences', 'staff_availability', 'hour_bank_entries'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;
