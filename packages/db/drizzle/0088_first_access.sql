-- The guardians of the current school who never signed in: no session and no SPID or CIE account
-- yet. The office follows them up (GET /office/today). registro_app does not read the auth
-- tables: this function answers only for members of the school set in app.school_id, and only
-- with their ids.
CREATE FUNCTION registro_guardians_without_first_access()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT m.user_id FROM memberships m
  WHERE m.school_id = current_setting('app.school_id', true)
    AND m.role = 'guardian'
    AND (m.ends_on IS NULL OR m.ends_on >= current_date)
    AND NOT EXISTS (SELECT 1 FROM auth_sessions s WHERE s.user_id = m.user_id)
    AND NOT EXISTS (SELECT 1 FROM auth_accounts a
                    WHERE a.user_id = m.user_id AND a.provider_id IN ('spid', 'cie'))
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_guardians_without_first_access() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_guardians_without_first_access() TO registro_app;
