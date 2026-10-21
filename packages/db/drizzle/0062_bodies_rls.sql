-- RLS, grants and guards for collegial bodies, meetings, minutes and elections (0061).
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['collegial_bodies', 'body_members', 'body_meetings', 'agenda_items',
  'meeting_attendance', 'meeting_minutes', 'elections', 'election_candidates']) AS t;--> statement-breakpoint

GRANT SELECT, INSERT ON collegial_bodies, body_members, body_meetings, agenda_items,
  meeting_attendance, meeting_minutes, elections, election_candidates TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON collegial_bodies, body_members, body_meetings, elections TO registro_app;--> statement-breakpoint
GRANT UPDATE (present, justified, recorded_by, recorded_at) ON meeting_attendance TO registro_app;--> statement-breakpoint
GRANT UPDATE (approved_at, approved_by) ON meeting_minutes TO registro_app;--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['collegial_bodies', 'body_members', 'body_meetings', 'elections'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- Minutes: approved once (function of 0041), then no more versions, attendance frozen.
CREATE TRIGGER guard_minutes_approval BEFORE UPDATE OF approved_at, approved_by ON meeting_minutes
FOR EACH ROW EXECUTE FUNCTION registro_guard_minutes_approval();--> statement-breakpoint
CREATE FUNCTION registro_guard_meeting_minutes_open() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM meeting_minutes
             WHERE meeting_id = NEW.meeting_id AND approved_at IS NOT NULL) THEN
    RAISE EXCEPTION 'minutes already approved' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_minutes_open BEFORE INSERT ON meeting_minutes
FOR EACH ROW EXECUTE FUNCTION registro_guard_meeting_minutes_open();--> statement-breakpoint
CREATE TRIGGER guard_attendance_open BEFORE UPDATE ON meeting_attendance
FOR EACH ROW EXECUTE FUNCTION registro_guard_meeting_minutes_open();
