-- RLS and grants for the decrees of absence (0209): an act, inserted once and never updated or
-- deleted. The school's rules for the counts and the decree are a jsonb column of schools.
SELECT registro_enable_tenant_rls('staff_decrees'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON staff_decrees TO registro_app;--> statement-breakpoint
GRANT UPDATE (staff_absence_rules) ON schools TO registro_app;
