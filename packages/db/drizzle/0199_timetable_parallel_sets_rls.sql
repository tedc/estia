-- RLS and grants for the school's sets of lessons at the same time (ORA-6): renamed, changed and
-- archived in place (every change is in audit_log), never deleted.
SELECT registro_enable_tenant_rls('timetable_parallel_sets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON timetable_parallel_sets TO registro_app;--> statement-breakpoint
GRANT UPDATE (name, teaching_ids, archived_at, updated_by, updated_at) ON timetable_parallel_sets TO registro_app;
