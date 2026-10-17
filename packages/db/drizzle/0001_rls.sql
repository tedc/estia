-- Row-Level Security: the application role only ever sees the school set by withTenant()
-- (packages/db/src/tenant.ts). current_setting(..., true) returns NULL when unset, and
-- NULL matches no row: forgetting withTenant() shows nothing instead of everything.

GRANT USAGE ON SCHEMA public TO registro_app;--> statement-breakpoint

ALTER TABLE "schools" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "schools" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT ON "schools" TO registro_app;--> statement-breakpoint
CREATE POLICY "schools_own_school" ON "schools"
  FOR SELECT TO registro_app
  USING ("id" = current_setting('app.school_id', true));--> statement-breakpoint

-- audit_log is append-only for the application: no UPDATE or DELETE grant at all.
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_log" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT ON "audit_log" TO registro_app;--> statement-breakpoint
CREATE POLICY "audit_log_own_school" ON "audit_log"
  FOR ALL TO registro_app
  USING ("school_id" = current_setting('app.school_id', true))
  WITH CHECK ("school_id" = current_setting('app.school_id', true));
