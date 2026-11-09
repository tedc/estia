-- Memberships are valid by the Italian day, not the server's: current_date is UTC, so between
-- midnight and 1 or 2 a.m. in Italy a role that ended yesterday still counted and one starting
-- today did not. Same bodies as 0006 and 0088, with the day of Europe/Rome.
CREATE OR REPLACE FUNCTION registro_memberships_of(p_user_id text)
RETURNS TABLE (school_id text, school_name text, role role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT m.school_id, s.name, m.role
  FROM memberships m JOIN schools s ON s.id = m.school_id
  WHERE m.user_id = p_user_id
    AND (m.starts_on IS NULL OR m.starts_on <= (now() AT TIME ZONE 'Europe/Rome')::date)
    AND (m.ends_on IS NULL OR m.ends_on >= (now() AT TIME ZONE 'Europe/Rome')::date)
  ORDER BY s.name, m.role
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION registro_guardians_without_first_access()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT m.user_id FROM memberships m
  WHERE m.school_id = current_setting('app.school_id', true)
    AND m.role = 'guardian'
    AND (m.ends_on IS NULL OR m.ends_on >= (now() AT TIME ZONE 'Europe/Rome')::date)
    AND NOT EXISTS (SELECT 1 FROM auth_sessions s WHERE s.user_id = m.user_id)
    AND NOT EXISTS (SELECT 1 FROM auth_accounts a
                    WHERE a.user_id = m.user_id AND a.provider_id IN ('spid', 'cie'))
$$;
