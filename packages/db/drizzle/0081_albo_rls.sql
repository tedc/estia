-- RLS, grants and guards for the albo online and Amministrazione trasparente (0080).
SELECT registro_enable_tenant_rls('public_notices'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('transparency_sections'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('transparency_items'::regclass);--> statement-breakpoint

-- An act on the albo is never changed after publication: only annulled, once, with a reason.
GRANT SELECT, INSERT ON public_notices TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON public_notices TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON public_notices FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Sections are added, then only retired; contents are published, then only withdrawn.
GRANT SELECT, INSERT ON transparency_sections TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON transparency_sections TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON transparency_sections FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT SELECT, INSERT ON transparency_items TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON transparency_items TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON transparency_items FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- Gapless: an act takes exactly the next number of its school and year. Concurrent inserts that
-- read the same maximum collide on public_notices_number_unique.
CREATE FUNCTION registro_guard_public_notice_number() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.number <> coalesce((SELECT max(n.number) FROM public_notices n
                             WHERE n.school_id = NEW.school_id AND n.year = NEW.year), 0) + 1 THEN
    RAISE EXCEPTION 'albo number out of sequence' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_public_notice_number BEFORE INSERT ON public_notices
FOR EACH ROW EXECUTE FUNCTION registro_guard_public_notice_number();--> statement-breakpoint

-- The file of an act on the albo is its published document: one file, with the fingerprint fixed
-- at publication, on an act not annulled; never withdrawn. A content of Amministrazione
-- trasparente takes files while it stands.
CREATE FUNCTION registro_guard_public_documents() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.owner_kind::text = 'public_notice' THEN
    IF TG_OP = 'UPDATE' THEN
      RAISE EXCEPTION 'a published document is not withdrawn' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public_notices n
                   WHERE n.id = NEW.owner_id AND n.school_id = NEW.school_id
                     AND n.cancelled_at IS NULL AND n.document_sha256 = NEW.sha256) THEN
      RAISE EXCEPTION 'not the published document' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM attachments a
               WHERE a.owner_kind::text = 'public_notice' AND a.owner_id = NEW.owner_id) THEN
      RAISE EXCEPTION 'the act already has its document' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NEW.owner_kind::text = 'transparency_item' AND TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM transparency_items i
                   WHERE i.id = NEW.owner_id AND i.school_id = NEW.school_id
                     AND i.cancelled_at IS NULL) THEN
      RAISE EXCEPTION 'not a published content' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_public_documents BEFORE INSERT OR UPDATE ON attachments
FOR EACH ROW EXECUTE FUNCTION registro_guard_public_documents();--> statement-breakpoint

-- The public pages of a school (albo, Amministrazione trasparente) are read without signing in:
-- the API finds the school by its codice meccanografico, then reads under the tenant policies
-- only what is published. SECURITY DEFINER bypasses the policies of schools, so this returns
-- only id and name, only for the exact code asked.
CREATE FUNCTION registro_public_school(p_ministry_code text)
RETURNS TABLE (school_id text, school_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.id, s.name FROM schools s WHERE s.ministry_code = p_ministry_code
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_public_school(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_public_school(text) TO registro_app;
