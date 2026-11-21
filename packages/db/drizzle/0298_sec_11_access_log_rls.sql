-- SEC-11: the sign-in events (0297). Written by sign-in (`registro_auth`), only added: no grant
-- to change or remove a row, for anyone but the owner. The application reads, under RLS, the rows
-- of the people with a membership in force in the current school (memberships is itself under RLS) valid
-- on the Italian day of the event: a school never sees the accesses of a person from before they
-- arrived or after they left (a substitute now in another school). The attempts on an email that
-- belongs to nobody stay out of every school.
ALTER TABLE access_log ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE access_log FORCE ROW LEVEL SECURITY;--> statement-breakpoint
GRANT INSERT ON access_log TO registro_auth;--> statement-breakpoint
CREATE POLICY access_log_from_sign_in ON access_log FOR INSERT TO registro_auth WITH CHECK (true);--> statement-breakpoint
GRANT SELECT ON access_log TO registro_app;--> statement-breakpoint
CREATE POLICY access_log_in_current_school ON access_log FOR SELECT TO registro_app
  USING (user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.user_id = access_log.user_id
      AND (m.starts_on IS NULL OR m.starts_on <= (access_log.occurred_at AT TIME ZONE 'Europe/Rome')::date)
      AND (m.ends_on IS NULL OR m.ends_on >= (access_log.occurred_at AT TIME ZONE 'Europe/Rome')::date)
      -- An invitation counts once accepted, and only from then (SEC-8): a school that invited an
      -- account does not watch its sign-ins before the person said yes.
      AND (m.invited_at IS NULL OR (m.accepted_at IS NOT NULL AND m.accepted_at <= access_log.occurred_at))));
