-- RLS and grants for the choices of students of age about their guardians (0190): an act, only
-- appended; the latest one stands. Whether students choose is a column of schools.
SELECT registro_enable_tenant_rls('adult_student_consents'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON adult_student_consents TO registro_app;--> statement-breakpoint
GRANT UPDATE (adult_students_choose) ON schools TO registro_app;
