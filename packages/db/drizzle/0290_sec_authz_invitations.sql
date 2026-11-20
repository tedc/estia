-- SEC-8: a person who already had an account and no role in a school takes a role there only once
-- they accept it after signing in (memberships.invited_at, 0289). The school picker lists only the
-- roles in force (not invited, or accepted); the pending invitations have their own function, with
-- the same limits: only the signed-in user's rows, only the columns the picker shows.
-- SEC-7 and SEC-14: the two new choices of schools are written by the presidenza.
CREATE OR REPLACE FUNCTION registro_memberships_of(p_user_id text)
RETURNS TABLE (school_id text, school_name text, role role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT m.school_id, s.name, m.role
  FROM memberships m JOIN schools s ON s.id = m.school_id
  WHERE m.user_id = p_user_id
    AND (m.invited_at IS NULL OR m.accepted_at IS NOT NULL)
    AND (m.starts_on IS NULL OR m.starts_on <= (now() AT TIME ZONE 'Europe/Rome')::date)
    AND (m.ends_on IS NULL OR m.ends_on >= (now() AT TIME ZONE 'Europe/Rome')::date)
  ORDER BY s.name, m.role
$$;--> statement-breakpoint
CREATE FUNCTION registro_invitations_of(p_user_id text)
RETURNS TABLE (membership_id text, school_id text, school_name text, role role, invited_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT m.id, m.school_id, s.name, m.role, m.invited_at
  FROM memberships m JOIN schools s ON s.id = m.school_id
  WHERE m.user_id = p_user_id
    AND m.invited_at IS NOT NULL AND m.accepted_at IS NULL AND m.declined_at IS NULL
    AND (m.ends_on IS NULL OR m.ends_on >= (now() AT TIME ZONE 'Europe/Rome')::date)
  ORDER BY s.name, m.role
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_invitations_of(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_invitations_of(text) TO registro_app;--> statement-breakpoint
GRANT UPDATE (staff_self_recording, register_override_roles) ON schools TO registro_app;
