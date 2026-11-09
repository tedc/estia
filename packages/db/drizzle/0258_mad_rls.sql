-- Messe a disposizione (PERS-10), tables of 0257. Offers are written by the public form as the
-- system, confirmed once, erased in place by the worker (personal columns emptied, the row and
-- its protocol entry stay), annulled with a reason, never deleted. Convocations answered once.
SELECT registro_enable_tenant_rls(t::regclass) FROM unnest(ARRAY[
  'mad_applications', 'mad_convocations', 'mad_mails'
]) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON mad_applications, mad_convocations, mad_mails TO registro_app;--> statement-breakpoint
GRANT UPDATE (family_name, given_name, tax_code, birth_date, email, phone, qualifications, experience, upload_key_hash, confirm_token_hash, confirmed_at, protocol_entry_id, retain_until, superseded_at, cv_filename, cv_content_type, cv_size_bytes, cv_sha256, cv_storage_key, erased_at, cancelled_at, cancelled_by, cancellation_reason) ON mad_applications TO registro_app;--> statement-breakpoint
GRANT UPDATE (answer, answered_at, answered_by, answer_note, cancelled_at, cancelled_by, cancellation_reason) ON mad_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, attempts, sent_at) ON mad_mails TO registro_app;--> statement-breakpoint
GRANT UPDATE (mad_open, mad_retention_months, mad_confirm_hours, mad_response_hours, mad_curriculum_required, mad_phone_required, mad_birth_date_required, mad_order, mad_privacy_notice, mad_declaration, mad_protocol_class_code, mad_registrar_id) ON schools TO registro_app;--> statement-breakpoint
-- Cancelled once, never un-cancelled: the same trigger as the other acts.
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON mad_applications FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON mad_convocations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- The person's data are written by the form and changed only to erase them; an erased offer
-- changes no more; a confirmation is written once.
CREATE FUNCTION registro_guard_mad_application() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.erased_at IS NOT NULL THEN
    RAISE EXCEPTION 'mad application erased';
  END IF;
  IF NEW.erased_at IS NULL AND (NEW.family_name IS DISTINCT FROM OLD.family_name
      OR NEW.given_name IS DISTINCT FROM OLD.given_name
      OR NEW.tax_code IS DISTINCT FROM OLD.tax_code
      OR NEW.birth_date IS DISTINCT FROM OLD.birth_date
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.phone IS DISTINCT FROM OLD.phone
      OR NEW.qualifications IS DISTINCT FROM OLD.qualifications
      OR NEW.experience IS DISTINCT FROM OLD.experience
      OR NEW.upload_key_hash IS DISTINCT FROM OLD.upload_key_hash) THEN
    RAISE EXCEPTION 'mad personal data are changed only to erase them';
  END IF;
  IF OLD.confirmed_at IS NOT NULL AND (NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
      OR NEW.protocol_entry_id IS DISTINCT FROM OLD.protocol_entry_id
      OR NEW.retain_until IS DISTINCT FROM OLD.retain_until) THEN
    RAISE EXCEPTION 'mad application already confirmed';
  END IF;
  IF OLD.cv_storage_key IS NOT NULL AND NEW.erased_at IS NULL
      AND NEW.cv_storage_key IS DISTINCT FROM OLD.cv_storage_key THEN
    RAISE EXCEPTION 'mad curriculum already attached';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_mad_application BEFORE UPDATE ON mad_applications
FOR EACH ROW EXECUTE FUNCTION registro_guard_mad_application();--> statement-breakpoint
CREATE FUNCTION registro_mad_answer_once() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.answer IS NOT NULL AND (NEW.answer IS DISTINCT FROM OLD.answer
      OR NEW.answered_at IS DISTINCT FROM OLD.answered_at
      OR NEW.answered_by IS DISTINCT FROM OLD.answered_by
      OR NEW.answer_note IS DISTINCT FROM OLD.answer_note) THEN
    RAISE EXCEPTION 'mad convocation already answered';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER mad_answer_once BEFORE UPDATE ON mad_convocations
FOR EACH ROW EXECUTE FUNCTION registro_mad_answer_once();--> statement-breakpoint
-- The worker sees one school at a time (RLS): these say which schools to open. Only ids.
CREATE FUNCTION registro_schools_with_pending_mad_mails()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT m.school_id FROM mad_mails m WHERE m.status = 'pending'
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_pending_mad_mails() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_pending_mad_mails() TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_schools_with_mad_due(p_now timestamptz, p_today date)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT a.school_id FROM mad_applications a
  WHERE a.erased_at IS NULL
    AND ((a.confirmed_at IS NULL AND a.confirm_by < p_now) OR a.retain_until < p_today)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_mad_due(timestamptz, date) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_mad_due(timestamptz, date) TO registro_app;--> statement-breakpoint
-- Who the automatic protocol entries are registered for is a person of the register.
ALTER TABLE "schools" ADD CONSTRAINT "schools_mad_registrar_fk" FOREIGN KEY ("mad_registrar_id") REFERENCES "public"."users"("id");
