-- The schools with notifications to deliver now, for the worker: registro_app sees one school at a
-- time (RLS), so it asks this function which schools to open. Only ids, never a row.
CREATE FUNCTION registro_schools_with_pending_notifications()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT o.school_id FROM notification_outbox o
  WHERE o.status = 'pending' AND o.mode = 'immediate'
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_pending_notifications() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_pending_notifications() TO registro_app;
