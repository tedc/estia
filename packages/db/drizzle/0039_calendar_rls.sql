-- RLS, grants and act protection for the school calendar (0038). Model: 0003_core_rls.sql.
SELECT registro_enable_tenant_rls('calendar_closures'::regclass);--> statement-breakpoint

GRANT SELECT, INSERT ON calendar_closures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
ON calendar_closures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON calendar_closures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint

-- The school's own calendar settings: the only columns of `schools` the application may change.
GRANT UPDATE (lesson_weekdays, annual_minutes_basis) ON schools TO registro_app;--> statement-breakpoint
CREATE POLICY "schools_update_own_school" ON "schools"
  FOR UPDATE TO registro_app
  USING ("id" = current_setting('app.school_id', true))
  WITH CHECK ("id" = current_setting('app.school_id', true));
