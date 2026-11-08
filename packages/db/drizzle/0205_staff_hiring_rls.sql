-- Graduatorie d'istituto and convocations of substitutes (PERS-9), tables of 0204. Entries,
-- posts and convocations are cancelled with a reason, never deleted; the classes of a post are
-- insert only; an answer is written once (trigger).
SELECT registro_enable_tenant_rls(t::regclass) FROM unnest(ARRAY[
  'hiring_ranking_entries', 'hiring_posts', 'hiring_post_classes', 'hiring_convocations'
]) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON hiring_ranking_entries, hiring_posts, hiring_post_classes, hiring_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON hiring_ranking_entries, hiring_posts TO registro_app;--> statement-breakpoint
GRANT UPDATE (mail_status, mail_attempts, mail_sent_at, answer, answered_at, answered_by, answer_note, user_id, contract_id, protocol_entry_id, cancelled_at, cancelled_by, cancellation_reason) ON hiring_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (hiring_convoke_count, hiring_response_hours, hiring_exclude_refusals, hiring_offer_to_employed, hiring_contact_note) ON schools TO registro_app;--> statement-breakpoint
-- Cancelled once, never un-cancelled: the same trigger as the other acts (0132).
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_ranking_entries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_posts FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_convocations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE FUNCTION registro_hiring_answer_once() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.answer IS NOT NULL AND (NEW.answer IS DISTINCT FROM OLD.answer
      OR NEW.answered_at IS DISTINCT FROM OLD.answered_at
      OR NEW.answered_by IS DISTINCT FROM OLD.answered_by
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.contract_id IS DISTINCT FROM OLD.contract_id
      OR NEW.protocol_entry_id IS DISTINCT FROM OLD.protocol_entry_id) THEN
    RAISE EXCEPTION 'hiring convocation already answered';
  END IF;
  -- An accepted convocation hired someone: it is never withdrawn afterwards.
  IF OLD.answer = 'accepted' AND NEW.cancelled_at IS NOT NULL AND OLD.cancelled_at IS NULL THEN
    RAISE EXCEPTION 'hiring convocation already accepted: it is not withdrawn';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER hiring_convocations_answer_once BEFORE UPDATE ON hiring_convocations
  FOR EACH ROW EXECUTE FUNCTION registro_hiring_answer_once();--> statement-breakpoint
-- The schools with convocation e-mails to send, for the worker (like 0111): only ids.
CREATE FUNCTION registro_schools_with_pending_convocations()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT c.school_id FROM hiring_convocations c
  WHERE c.mail_status = 'pending' AND c.cancelled_at IS NULL
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_pending_convocations() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_pending_convocations() TO registro_app;
