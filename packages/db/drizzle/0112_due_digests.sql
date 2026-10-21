-- The schools with digests that may be due, for the worker (ids only): pending rows in daily-digest
-- mode up to `p_day`; the worker decides inside the school whether its digest hour has come.
CREATE FUNCTION registro_schools_with_digests(p_day date)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT o.school_id FROM notification_outbox o
  WHERE o.status = 'pending' AND o.mode = 'digest' AND o.digest_on <= p_day
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_digests(date) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_digests(date) TO registro_app;
