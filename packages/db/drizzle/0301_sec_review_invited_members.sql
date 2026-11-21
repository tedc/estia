-- Review of the security integration (SEC-5, SEC-6 against SEC-8). An invitation not yet accepted
-- is not a membership (0294): the inviting school must not act on an account that belongs to
-- other schools only because it typed its email. Two places still counted any membership row:
-- - registro_revoke_member_sessions (0293): the presidenza could close, again and again, every
--   session of a person of another school, and the count it returns said whether the account
--   existed and was in use;
-- - the update policy of users (0003): the office could change the name the person shows in
--   every school.
-- Both now count only the roles in force here: never invited, or accepted. Closing sessions also
-- wants a role not ended: a person who left is maybe in another school now. The grants stay.
CREATE OR REPLACE FUNCTION registro_revoke_member_sessions(p_user_id text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE closed integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM memberships m
                 WHERE m.user_id = p_user_id
                   AND m.school_id = current_setting('app.school_id', true)
                   AND (m.invited_at IS NULL OR m.accepted_at IS NOT NULL)
                   AND (m.ends_on IS NULL OR m.ends_on >= (now() AT TIME ZONE 'Europe/Rome')::date)) THEN
    RETURN 0;
  END IF;
  DELETE FROM auth_sessions WHERE user_id = p_user_id;
  GET DIAGNOSTICS closed = ROW_COUNT;
  RETURN closed;
END;
$$;--> statement-breakpoint
ALTER POLICY users_update_in_current_school ON users
  USING (EXISTS (SELECT 1 FROM memberships m WHERE m.user_id = users.id
                 AND (m.invited_at IS NULL OR m.accepted_at IS NOT NULL)));
