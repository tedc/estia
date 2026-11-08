-- Grants for RES-1 (bookings with approval, lessons in a room, the school's booking rules).
-- SELECT and INSERT on the tables are already granted (0066 and the timetable migration): new
-- columns are covered by table-level grants. Only UPDATE is per column.
GRANT UPDATE (needs_approval) ON resources TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, approved_by, approved_at) ON resource_bookings TO registro_app;--> statement-breakpoint
GRANT UPDATE (booking_max_minutes, booking_max_repeat_weeks, booking_timetable_blocks,
  booking_unknown_bell_blocks_day, booking_approvers) ON schools TO registro_app;--> statement-breakpoint

-- An approval is an act: once approved, a booking never goes back to pending and its approval
-- is not rewritten (it can still be cancelled with a reason).
CREATE FUNCTION registro_guard_booking_approval() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'approved' AND (NEW.status IS DISTINCT FROM OLD.status
      OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
      OR NEW.approved_at IS DISTINCT FROM OLD.approved_at) THEN
    RAISE EXCEPTION 'resource booking % is already approved', OLD.id USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER guard_booking_approval BEFORE UPDATE OF status, approved_by, approved_at
ON resource_bookings FOR EACH ROW EXECUTE FUNCTION registro_guard_booking_approval();
