-- RLS, grants and act protection for field trips (0049).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['field_trips', 'field_trip_classes', 'trip_participants', 'trip_companions']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON field_trips, field_trip_classes, trip_participants, trip_companions
TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON field_trips, trip_participants, trip_companions TO registro_app;--> statement-breakpoint
GRANT UPDATE (consent_form_id, approved_at, approved_by) ON field_trips TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['field_trips', 'trip_participants', 'trip_companions'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- The approval and the authorisation form are set once.
CREATE FUNCTION registro_guard_trip_once() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.approved_at IS NOT NULL AND NEW.approved_at IS DISTINCT FROM OLD.approved_at THEN
    RAISE EXCEPTION 'trip already approved' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.consent_form_id IS NOT NULL AND NEW.consent_form_id IS DISTINCT FROM OLD.consent_form_id THEN
    RAISE EXCEPTION 'authorisation already asked' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_trip_once BEFORE UPDATE OF consent_form_id, approved_at, approved_by
ON field_trips FOR EACH ROW EXECUTE FUNCTION registro_guard_trip_once();
