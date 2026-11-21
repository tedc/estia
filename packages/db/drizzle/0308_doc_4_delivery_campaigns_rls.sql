-- RLS, grants and act protection for the delivery campaigns and their paper deliveries (DOC-4,
-- 0307). A campaign changes only its deadline while open, and is closed or cancelled once (with
-- author, time and reason), never deleted; once closed or cancelled it takes no change at all. A
-- paper delivery is only added, and cancelled once with a reason.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['delivery_campaigns', 'delivery_paper_records']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON delivery_campaigns, delivery_paper_records TO registro_app;--> statement-breakpoint
GRANT UPDATE (deadline, closed_at, closed_by, cancelled_at, cancelled_by, cancellation_reason)
ON delivery_campaigns TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON delivery_paper_records TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON delivery_campaigns FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON delivery_paper_records FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- A closed or cancelled campaign is final: no new deadline, no reopening.
CREATE FUNCTION registro_guard_delivery_campaign() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.closed_at IS NOT NULL OR OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'delivery campaign closed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_delivery_campaign BEFORE UPDATE ON delivery_campaigns
FOR EACH ROW EXECUTE FUNCTION registro_guard_delivery_campaign();--> statement-breakpoint

-- A paper delivery goes only to an open campaign, and is cancelled only while the campaign is
-- open: a closed or cancelled campaign keeps its paper deliveries as they are. FOR SHARE: a
-- closing running at the same time waits for this record or is seen here.
CREATE FUNCTION registro_guard_delivery_paper_record() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE c record;
BEGIN
  SELECT closed_at, cancelled_at INTO c FROM delivery_campaigns
  WHERE school_id = NEW.school_id AND id = NEW.campaign_id
  FOR SHARE;
  IF c.closed_at IS NOT NULL OR c.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'delivery campaign closed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_delivery_paper_record BEFORE INSERT OR UPDATE ON delivery_paper_records
FOR EACH ROW EXECUTE FUNCTION registro_guard_delivery_paper_record();
