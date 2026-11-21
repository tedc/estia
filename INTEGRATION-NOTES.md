# Integration notes: security groups SEC-1..20 (branch `integrate-security`)

The integration report (five merges, migrations 0290-0300) is in the merge commits and in the
integrator's summary. This file keeps the adversarial review of that work.

## Review

Reviewed on 21/11 in `/Users/edograndinetti/Sites/registro-security`, test database
`registro_test_security` on port 5433.

### What was checked

- **Merge resolutions.** For each of the five merges, every line added by either parent since the
  merge base was looked for in the merge result. What is missing is expected: the SEC-1 approach
  in `people.service.ts` (`taxCodeToBind`, `existingAccount`) replaced by the SEC-8 choice
  («nessun oracolo», docs/decisions.md 21/11), the function signatures combined
  (`rolesIn` with both `idleMinutes` and `secondFactorRoles`), the regenerated client
  (`packages/client/src/paths.ts`), the old migration numbers in the cards, the preference matrix
  counts (30 to 32). Both sides of the access-log and identity hooks in `auth.ts` are there
  (`identity.link` in audit_log and `identity_linked` in access_log), `checkStudentAccount` still
  runs before an account is linked, `/accedi` keeps `method="post"`.
- **Migrations.** 0290-0300 are numbered in order, the journal has 301 entries without gaps or
  duplicates, and the whole chain applies on a database dropped and created again (301 applied).
  Every new table has RLS enabled and forced (`core-model.test.ts`); `access_log` has its RLS
  tests; `auth_two_factors`, `auth_rate_limits` and `auth_sign_in_failures` had none in
  `rls.test.ts`: added.
- **Auth bridge.** `AUTH_ROUTES` lets through the second factor (`verify-totp`,
  `verify-backup-code`, `enable`, `disable`, `get-totp-uri`, `generate-backup-codes`) and
  `change-password`; paths are normalized before the check and before the lockout key. The rate
  rules of Better Auth 1.7.10 do match wildcards (`/two-factor/*`), keyed by address and path;
  the plugin also counts the attempts of each challenge (`2fa-attempts-…`).
- **Lockout.** Counted before the password is tried, under a row lock; 2xx clears, 401 keeps,
  anything else gives the attempt back.
- **Recent sign-in.** Required for the sign-in methods, the second-factor roles, the session
  settings, the roles with powers and the principal's handover.

### Fixed

1. **An invitation gave power over an account of another school** (SEC-5/SEC-6 against SEC-8).
   `registro_revoke_member_sessions` and the update policy of `users` counted any membership row,
   so a school could type the email of a person of another school (`POST /members` creates an
   invitation) and then close every session of that person at will, with the count telling whether
   the account existed and was in use, or change the name the person shows in every school.
   Migration `0301_sec_review_invited_members.sql` (function: only roles in force and not ended;
   policy: only roles in force), and `SessionsService.closeMember` and `setDisplayName` answer
   `404 member_not_found` for a person only invited. Tests: `rls.test.ts` (function, policy, and
   that both work once accepted), `sessions.e2e.test.ts` (fails without the API change).
2. **A wrong second-factor code was a refused sign-in of nobody.** The access-log hook looked for
   the email in the body, which `verify-totp` does not have, so `user_id` was null and no school saw
   it. Now the person is read from the challenge cookie; a wrong code while turning the app on is
   not recorded as a sign-in. Test in `second-factor.e2e.test.ts` (fails without the change).
3. RLS test that `registro_app` cannot touch the three sign-in tables and `registro_auth` can.
4. Cards SEC-12 and SEC-20 cited migration 0289 instead of 0299.

### Still open or not verified

- The SQL comments of `0295` and `0300` still say «0289»; left as they are, since an applied
  migration is not edited.
- The idle timeout of the school is checked only by `SchoolContextGuard`: routes behind the session
  alone (`/me/sessions`, invitations, Better Auth's own) do not close an idle session.
- `annulOthersRoles` (SEC-7, who may cancel others' acts) is in the `REGISTER` group, which does
  not ask a recent sign-in; widening it is a power over the school like the roles.
- `member.add` in audit_log has `taxCodeAdded: false` when the codice fiscale is already of another
  account: the presidenza reads it (SEC-11), a small oracle on the codice fiscale (SEC-25).
- `users` rows of invited accounts stay readable by the inviting school (the `display_name` oracle
  the integrator listed, SEC-8).
- SEC-16, SEC-18, SEC-19 are not done (their cards say so); not part of these groups.
- Web e2e not rerun: no web file changed in the review.
