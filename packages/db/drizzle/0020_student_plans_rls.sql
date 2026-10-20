-- RLS and grants for PEI/PDP (0019). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('student_plans');--> statement-breakpoint

-- Versions are only added and read: no UPDATE, no DELETE, ever.
GRANT SELECT, INSERT ON student_plans TO registro_app;
