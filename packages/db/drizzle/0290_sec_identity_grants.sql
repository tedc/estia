-- SEC-4: the authenticator apps are sign-in data, like the sessions: only `registro_auth` sees
-- them, the application role has no grant at all.
ALTER TABLE "auth_two_factors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "auth_two_factors" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "auth_two_factors" TO registro_auth;--> statement-breakpoint
CREATE POLICY for_sign_in ON "auth_two_factors" FOR ALL TO registro_auth USING (true) WITH CHECK (true);--> statement-breakpoint
GRANT UPDATE (two_factor_enabled) ON "users" TO registro_auth;--> statement-breakpoint
-- The presidenza chooses the roles that need it (SEC-4, school-settings/criteria.ts SECOND_FACTOR).
GRANT UPDATE (second_factor_roles) ON "schools" TO registro_app;--> statement-breakpoint

-- SEC-2: a password chosen by a school's office also opened the person's other schools. Those
-- passwords stop signing in: the hash stays, the person chooses a new one from an invitation,
-- which clears the mark. How they are told apart from the ones the person chose:
-- - the office wrote them with the database clock (`now()`, microseconds), in the same insert as
--   the account, and nobody changed them since: created_at = updated_at;
-- - Better Auth writes a password the person chose from an invitation with the clock of Node
--   (milliseconds, so the microseconds are a multiple of 1000), or updates the row (a reset or a
--   change moves updated_at).
-- One office password in a thousand has a round millisecond and stays valid: the integration
-- notes and docs/auth.md say so, and the school can invite anyone again.
UPDATE "auth_accounts" SET "password_invalidated_at" = now()
WHERE "provider_id" = 'credential' AND "password" IS NOT NULL
  AND "created_at" = "updated_at"
  AND (extract(microseconds FROM "created_at")::bigint % 1000) <> 0
  AND "password_invalidated_at" IS NULL;
