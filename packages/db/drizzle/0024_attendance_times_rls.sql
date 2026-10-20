-- RLS and grants for the bell schedule (0023). Model: 0016_timetable_rls.sql.
SELECT registro_enable_tenant_rls('slot_times');--> statement-breakpoint

-- Managed data with history, like the timetable: rows are added and ended, never edited.
GRANT SELECT, INSERT ON slot_times TO registro_app;--> statement-breakpoint
GRANT UPDATE (valid_to) ON slot_times TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_slot_time_end BEFORE UPDATE OF valid_to ON slot_times
FOR EACH ROW EXECUTE FUNCTION registro_guard_timetable_end();
