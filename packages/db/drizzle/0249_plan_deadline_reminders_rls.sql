-- RLS and grants for the reminders of the plan deadlines (PLAN-6): one row per deadline,
-- written once and never changed (who was told is in notification_outbox). The school's days
-- and recipients are two columns of schools. The worker lists the schools with a year running.
SELECT registro_enable_tenant_rls('plan_deadline_reminders'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON plan_deadline_reminders TO registro_app;--> statement-breakpoint
GRANT UPDATE (plan_reminder_days, plan_reminder_to) ON schools TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_schools_with_running_year(p_day date)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT y.school_id FROM school_years y
  WHERE y.starts_on <= p_day AND y.ends_on >= p_day
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_running_year(date) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_running_year(date) TO registro_app;
