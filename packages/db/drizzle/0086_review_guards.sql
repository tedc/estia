-- Security review of 21/10/2026: guards the API already applies, now in the database too.
-- Additive only. The CHECKs are NOT VALID: they hold for every new or changed row without failing
-- the upgrade of a database whose old rows broke them (docs/rules/database.md, rule 10).

-- Required text is not blank.
ALTER TABLE "body_meetings" ADD CONSTRAINT "body_meetings_place_check" CHECK (btrim("place") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_display_name_check" CHECK (btrim("display_name") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_display_name_check" CHECK (btrim("display_name") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_display_name_check" CHECK (btrim("display_name") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD CONSTRAINT "textbook_adoptions_text_check" CHECK (btrim("title") <> '' and btrim("authors") <> '' and btrim("publisher") <> '' and btrim("section") <> '' and ("decision_reference" is null or btrim("decision_reference") <> '')) NOT VALID;--> statement-breakpoint
ALTER TABLE "competence_models" ADD CONSTRAINT "competence_models_reference_check" CHECK (btrim("reference") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_text_check" CHECK (btrim("filename") <> '' and btrim("content_type") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "communications" ADD CONSTRAINT "communications_text_check" CHECK (btrim("title") <> '' and btrim("body") <> '') NOT VALID;--> statement-breakpoint
-- Optional text is absent or meaningful, never an empty string.
ALTER TABLE "message_reports" ADD CONSTRAINT "message_reports_outcome_check" CHECK ("outcome" is null or btrim("outcome") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "transparency_items" ADD CONSTRAINT "transparency_items_body_check" CHECK ("body" is null or btrim("body") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "protocol_entries" ADD CONSTRAINT "protocol_entries_sender_reference_check" CHECK ("sender_reference" is null or btrim("sender_reference") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_reason_check" CHECK ("decision_reason" is null or btrim("decision_reason") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_return_reason_check" CHECK ("return_reason" is null or btrim("return_reason") <> '') NOT VALID;--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_end_text_check" CHECK (("destination" is null or btrim("destination") <> '') and ("end_note" is null or btrim("end_note") <> '')) NOT VALID;--> statement-breakpoint
-- A student not admitted has the motivation of the council (as deferred outcomes already do).
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_motivation_check" CHECK ("outcome" is distinct from 'not_admitted' or ("outcome_motivation" is not null and btrim("outcome_motivation") <> '')) NOT VALID;--> statement-breakpoint

-- The files of an approved act (a document, the minutes of a body or of a scrutiny) are part of
-- it: none is added and none withdrawn once it is approved.
CREATE FUNCTION registro_guard_approved_act_files() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.owner_kind::text = 'school_document' AND EXISTS (
        SELECT 1 FROM school_documents d
        WHERE d.id = NEW.owner_id AND d.school_id = NEW.school_id AND d.status::text = 'approved'))
     OR (NEW.owner_kind::text = 'meeting_minutes' AND EXISTS (
        SELECT 1 FROM meeting_minutes m
        WHERE m.id = NEW.owner_id AND m.school_id = NEW.school_id AND m.approved_at IS NOT NULL))
     OR (NEW.owner_kind::text = 'scrutiny_minutes' AND EXISTS (
        SELECT 1 FROM scrutiny_minutes m
        WHERE m.id = NEW.owner_id AND m.school_id = NEW.school_id AND m.approved_at IS NOT NULL))
  THEN
    RAISE EXCEPTION 'the act is approved: its files are neither added nor withdrawn'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_approved_act_files BEFORE INSERT OR UPDATE ON attachments
FOR EACH ROW EXECUTE FUNCTION registro_guard_approved_act_files();--> statement-breakpoint

-- One published document per act of the albo, also for two uploads at the same moment.
CREATE UNIQUE INDEX "attachments_public_notice_unique" ON "attachments" USING btree ("owner_id") WHERE "owner_kind" = 'public_notice';
