-- RLS and grants for what a school changes of the rules of its levels (ORD-3, 0320). A parameter
-- of the school, not an act: the presidenza writes the row again (UPDATE of the values only),
-- every change is in audit_log, the row is never deleted (null columns go back to the default).
SELECT registro_enable_tenant_rls('school_level_rules'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON school_level_rules TO registro_app;--> statement-breakpoint
GRANT UPDATE (judgement_scale, behaviour_scale, pass_mark, max_debt_subjects,
  civic_education_minutes, orientation_minutes, students_per_companion, updated_at, updated_by)
  ON school_level_rules TO registro_app;
