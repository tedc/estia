-- PROT-5: the emergency protocol register (DPR 445/2000, art. 63). A register is opened once and
-- closed once (end, who, when); its entries never change nor are deleted; the ordinary entry
-- carries the link, written at INSERT. The school's rules are columns of schools.
SELECT registro_enable_tenant_rls('protocol_emergency_registers'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('protocol_emergency_entries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_emergency_registers TO registro_app;--> statement-breakpoint
GRANT UPDATE (ended_at, closed_at, closed_by) ON protocol_emergency_registers TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON protocol_emergency_entries TO registro_app;--> statement-breakpoint
GRANT UPDATE (emergency_protocol_prefix, emergency_protocol_numbering,
  emergency_protocol_openers) ON schools TO registro_app;--> statement-breakpoint

-- A closed emergency register is an act: it is never reopened nor closed again with another end.
CREATE FUNCTION registro_guard_emergency_register_closed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.closed_at IS NOT NULL THEN
    RAISE EXCEPTION 'emergency_register_closed: register % is already closed', OLD.id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER guard_emergency_register_closed BEFORE UPDATE ON protocol_emergency_registers
FOR EACH ROW EXECUTE FUNCTION registro_guard_emergency_register_closed();--> statement-breakpoint

-- Nothing is registered in a closed emergency register: its entries were already carried.
CREATE FUNCTION registro_guard_emergency_entry_open() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM protocol_emergency_registers r
             WHERE r.id = NEW.register_id AND r.closed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'emergency_register_closed: register % is closed', NEW.register_id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER guard_emergency_entry_open BEFORE INSERT ON protocol_emergency_entries
FOR EACH ROW EXECUTE FUNCTION registro_guard_emergency_entry_open();
