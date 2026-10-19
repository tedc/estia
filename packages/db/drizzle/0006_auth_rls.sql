-- Sign-in happens before the school is known, so it cannot run under the tenant policies.
-- It runs as `registro_auth`, which sees users and the auth tables and nothing else.
GRANT USAGE ON SCHEMA public TO registro_auth;--> statement-breakpoint

GRANT SELECT, INSERT ON users TO registro_auth;--> statement-breakpoint
GRANT UPDATE (email, email_verified, display_name, image, tax_code, updated_at) ON users TO registro_auth;--> statement-breakpoint
CREATE POLICY users_for_sign_in ON users FOR ALL TO registro_auth USING (true) WITH CHECK (true);--> statement-breakpoint

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['auth_sessions', 'auth_accounts', 'auth_verifications'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO registro_auth', t);
    EXECUTE format('CREATE POLICY for_sign_in ON %I FOR ALL TO registro_auth USING (true) WITH CHECK (true)', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- The schools and roles of one user, across schools: what the school picker needs before a
-- school is chosen. SECURITY DEFINER bypasses the tenant policies, so it returns only these
-- three columns, only for the user the API passes (always the signed-in user), only for
-- memberships valid today.
CREATE FUNCTION registro_memberships_of(p_user_id text)
RETURNS TABLE (school_id text, school_name text, role role)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT m.school_id, s.name, m.role
  FROM memberships m JOIN schools s ON s.id = m.school_id
  WHERE m.user_id = p_user_id
    AND (m.starts_on IS NULL OR m.starts_on <= current_date)
    AND (m.ends_on IS NULL OR m.ends_on >= current_date)
  ORDER BY s.name, m.role
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_memberships_of(text) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_memberships_of(text) TO registro_app;
