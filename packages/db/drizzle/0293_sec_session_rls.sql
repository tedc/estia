-- Sessions and sign-in (SEC-3, SEC-5, SEC-6 of the security audit of 20/11).

-- The limits of sign-in are auth data, like the sessions: only registro_auth reads and writes
-- them; the application role has no grant at all (0006).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['auth_rate_limits', 'auth_sign_in_failures'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO registro_auth', t);
    EXECUTE format('CREATE POLICY for_sign_in ON %I FOR ALL TO registro_auth USING (true) WITH CHECK (true)', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- The school's choices on sessions and sign-in (SessionSettings), changed by the presidenza.
GRANT UPDATE (session_idle_minutes, session_fresh_minutes, sign_in_lockout_threshold, sign_in_lockout_seconds, sign_in_lockout_notice_roles) ON schools TO registro_app;--> statement-breakpoint

-- The author's name is fixed on the act when it is written: whatever the insert says, it is the
-- name the person has at that moment, and no grant lets anyone change it afterwards.
CREATE FUNCTION registro_fix_author_name() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.author_name := (SELECT u.display_name FROM users u WHERE u.id = NEW.author_id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER fix_author_name BEFORE INSERT ON messages
FOR EACH ROW EXECUTE FUNCTION registro_fix_author_name();--> statement-breakpoint
CREATE TRIGGER fix_author_name BEFORE INSERT ON communications
FOR EACH ROW EXECUTE FUNCTION registro_fix_author_name();--> statement-breakpoint
-- The acts written before: the name they show today, the best that is known.
UPDATE messages m SET author_name = u.display_name FROM users u WHERE u.id = m.author_id AND m.author_name IS NULL;--> statement-breakpoint
UPDATE communications c SET author_name = u.display_name FROM users u WHERE u.id = c.author_id AND c.author_name IS NULL;--> statement-breakpoint

-- The presidenza closes every session of a member of its school (SEC-5): registro_app does not
-- read the auth tables, so this function does it, only for a person with a membership in the
-- school set in app.school_id, and says how many sessions it closed.
CREATE FUNCTION registro_revoke_member_sessions(p_user_id text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE closed integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM memberships m
                 WHERE m.user_id = p_user_id
                   AND m.school_id = current_setting('app.school_id', true)) THEN
    RETURN 0;
  END IF;
  DELETE FROM auth_sessions WHERE user_id = p_user_id;
  GET DIAGNOSTICS closed = ROW_COUNT;
  RETURN closed;
END;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_revoke_member_sessions(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_revoke_member_sessions(text) TO registro_app;
