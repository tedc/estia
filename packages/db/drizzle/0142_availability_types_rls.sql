-- RLS and grants for the school's own types of hour at disposal (0141): renamed, reordered and
-- archived in place (every change is in audit_log), never deleted. The school's order of the
-- cover criteria is a column of schools. Old rows of staff_availability keep their `kind` and no
-- type: they read as plain hours at disposal.
SELECT registro_enable_tenant_rls('availability_types'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON availability_types TO registro_app;--> statement-breakpoint
GRANT UPDATE (name, position, archived_at) ON availability_types TO registro_app;--> statement-breakpoint
GRANT UPDATE (cover_criteria) ON schools TO registro_app;
