-- RLS, grants and guards for meetings and report cards between paper and register (HYB-10).
-- A confirmation of the pagella is written once and never changed; a paper receipt is written
-- once and only cancelled, with a reason; «colloquio avvenuto» is written once on the booking.
SELECT registro_enable_tenant_rls('report_card_acknowledgements'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON report_card_acknowledgements TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('report_card_paper_receipts'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON report_card_paper_receipts TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON report_card_paper_receipts TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON report_card_paper_receipts FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- booked_by is written with the booking (INSERT already granted); only the held mark is updated.
GRANT UPDATE (held_at, held_by) ON meeting_bookings TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_meeting_held() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.held_at IS NOT NULL
     AND (NEW.held_at IS DISTINCT FROM OLD.held_at OR NEW.held_by IS DISTINCT FROM OLD.held_by) THEN
    RAISE EXCEPTION 'meeting already marked held' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_meeting_held BEFORE UPDATE OF held_at, held_by ON meeting_bookings
FOR EACH ROW EXECUTE FUNCTION registro_guard_meeting_held();--> statement-breakpoint
GRANT UPDATE (meeting_booking_channel, report_card_receipt_channel) ON schools TO registro_app;
