-- RLS and grants for the book list of students and families (TXT-2). The activation code is not
-- an act of the register: who keeps it (the student or the family) changes and removes it; every
-- change is in audit_log without the code.
SELECT registro_enable_tenant_rls('textbook_activation_codes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON textbook_activation_codes TO registro_app;--> statement-breakpoint
GRANT UPDATE (code, saved_by, updated_at) ON textbook_activation_codes TO registro_app;--> statement-breakpoint
GRANT UPDATE (digital_url) ON textbook_adoptions TO registro_app;--> statement-breakpoint
GRANT UPDATE (textbook_families_see_recommended, textbook_activation_codes) ON schools TO registro_app;--> statement-breakpoint

-- Decided once, but the digital link is not part of what the board decided: it may change.
CREATE OR REPLACE FUNCTION registro_guard_adoption_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'proposed'
     AND (to_jsonb(NEW) - 'digital_url') IS DISTINCT FROM (to_jsonb(OLD) - 'digital_url') THEN
    RAISE EXCEPTION 'adoption already decided' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
