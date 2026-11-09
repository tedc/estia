-- RLS, grants and guards for the presence of the personnel (PERS-13): timetables, badges,
-- clock-ins and closings are acts, cancelled once with a reason, never edited; a rest request is
-- decided once and withdrawn only while pending. The school's choices are columns of schools.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['staff_schedules', 'staff_badges', 'staff_clock_ins',
  'staff_attendance_closings', 'staff_rest_requests']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON staff_schedules, staff_badges, staff_clock_ins,
  staff_attendance_closings, staff_rest_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
  ON staff_schedules, staff_badges, staff_clock_ins, staff_attendance_closings TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decided_by, decided_at, decision_reason, hour_bank_entry_id,
  cancelled_at, cancelled_by, cancellation_reason) ON staff_rest_requests TO registro_app;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['staff_schedules', 'staff_badges', 'staff_clock_ins',
    'staff_attendance_closings', 'staff_rest_requests'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint
CREATE FUNCTION registro_guard_staff_rest_request() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'rest request already decided' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'rest request withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_staff_rest_request BEFORE UPDATE ON staff_rest_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_staff_rest_request();--> statement-breakpoint
GRANT UPDATE (staff_clock_recording, staff_tolerance_minutes, staff_overtime_minimum_minutes,
  staff_overtime_block_minutes, staff_off_closure_kinds) ON schools TO registro_app;
