-- Changes by hand in a timetable draft (ORA-4). The table already has RLS (0137:
-- registro_enable_tenant_rls) and INSERT: based_on and locked are written on insert. Only the
-- locked hours and the record of the change by hand are changed in place; `result` is already
-- updatable (0137), `based_on` stays not updatable.
GRANT UPDATE (locked, edited_at, edited_by) ON timetable_drafts TO registro_app;--> statement-breakpoint
-- The worker looks for the schools with drafts left running since before an instant, then puts
-- them back in the queue inside each school (withTenant): status and started_at are updatable.
CREATE FUNCTION registro_schools_with_stale_timetable_drafts(started_before timestamptz)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT d.school_id FROM timetable_drafts d
  WHERE d.status = 'running' AND d.started_at < started_before
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_stale_timetable_drafts(timestamptz) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_stale_timetable_drafts(timestamptz) TO registro_app;
