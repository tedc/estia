-- RLS, grants and protections for parent-teacher meetings (0013). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['meeting_slots', 'meeting_bookings']) AS t;--> statement-breakpoint

-- Slots and bookings are offered and cancelled, never edited or deleted.
GRANT SELECT, INSERT ON meeting_slots, meeting_bookings TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON meeting_slots, meeting_bookings TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['meeting_slots', 'meeting_bookings'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- Capacity holds even against concurrent bookings: the slot row is locked while counting.
CREATE FUNCTION registro_guard_meeting_capacity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  slot meeting_slots%ROWTYPE;
  booked integer;
BEGIN
  SELECT * INTO slot FROM meeting_slots WHERE id = NEW.slot_id FOR UPDATE;
  IF slot.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'meeting slot cancelled' USING ERRCODE = 'check_violation';
  END IF;
  SELECT count(*) INTO booked FROM meeting_bookings
  WHERE slot_id = NEW.slot_id AND cancelled_at IS NULL;
  IF booked >= slot.capacity THEN
    RAISE EXCEPTION 'meeting slot full' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_meeting_capacity BEFORE INSERT ON meeting_bookings
FOR EACH ROW EXECUTE FUNCTION registro_guard_meeting_capacity();
