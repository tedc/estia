-- The daily caps of the public MAD form (SEC-12, 0289) are school parameters: the presidenza
-- changes them through the API (`POST /school/mad-settings`, `limits`), as the other MAD choices.
GRANT UPDATE (mad_daily_submissions, mad_daily_upload_kb, mad_daily_protocol_entries, mad_curriculum_max_kb) ON schools TO registro_app;--> statement-breakpoint
-- The worker sweeps the curricula nobody points to (SEC-12, FUP-45) school by school (RLS): this
-- says which schools ever received an offer. Only ids.
CREATE FUNCTION registro_schools_with_mad()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT a.school_id FROM mad_applications a
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_mad() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_mad() TO registro_app;
