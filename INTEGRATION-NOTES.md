# Integration notes — group «identity» (SEC-1, SEC-2, SEC-4)

Branch `worktree-wf_3237a632-b7c-1`, from `8ab9a68`. Cards: `docs/tasks/SEC-1.md`,
`docs/tasks/SEC-2.md`, `docs/tasks/SEC-4.md` (each says what is done and what stays open).
Decision: `docs/decisions.md`, entry of 20/11 «Identità SPID e CIE solo per codice fiscale…».
This file is for the integrator: delete it after merging.

## Migrations (renumber if other groups land first)

| File                                         | What                                                                                     |
|----------------------------------------------|------------------------------------------------------------------------------------------|
| `packages/db/drizzle/0289_sec_identity.sql`  | generated: `notification_kind` + `account_notice`; table `auth_two_factors`; `auth_accounts.password_invalidated_at`; `auth_sessions.second_factor`; `schools.second_factor_roles` (default: presidenza, DSGA, segreteria, assistenti amministrativi); `users.two_factor_enabled`; dedupe of `spid`/`cie` accounts, then unique partial index `auth_accounts_one_identity_idx` |
| `packages/db/drizzle/0290_sec_identity_grants.sql` | custom: RLS and grants of `auth_two_factors` (only `registro_auth`), `UPDATE (two_factor_enabled)` on `users` for `registro_auth`, `UPDATE (second_factor_roles)` on `schools` for `registro_app`; marks passwords chosen by an office as invalidated |

Both are additive. The `UPDATE` in 0290 only sets a new column; no row is deleted except
duplicate `spid`/`cie` sign-in links in 0289 (sign-in links, not acts; the newest is kept).
When renumbering: rename both files, fix `packages/db/drizzle/meta/_journal.json` (`idx`, `tag`) and the snapshot
names, and the numbers quoted in `docs/deploy.md` and the cards.

## Shared files touched (small edits)

- `apps/api/src/app.module.ts`: `createAuth(..., { onAuthEvent: authAuditWriter(app.db) })`.
- `packages/db/src/schema/auth.ts`, `users.ts`, `schools.ts`; `packages/domain/src/ids.ts`
  (prefix `authTwoFactor: 'tfa'`), `vocabulary.ts` and `packages/contracts/src/notifications.ts`
  (kind `account_notice` at the end), `packages/domain/src/notifications.ts`.
- `apps/api/src/school-settings/criteria.ts` (group `SECOND_FACTOR`) and
  `school-settings.controller.ts` (`/school/second-factor-settings`).
- `apps/api/test/harness.ts`: `passwordSession()` now marks the session with a second factor
  unless `{ secondFactor: false }`; new `sessionTokenOf()`. `apps/api/test/school.ts`: `addMember`
  no longer sends `password`, new `choosePassword()`. **Other groups' new tests that post
  `/members` with `password` will now get `400 password_not_accepted`**: use `choosePassword()`
  after `POST /members`, as `apps/api/test/school.ts` does.
- `apps/web/src/app/accedi/page.tsx`: the second-factor step and the `PASSWORD_RESET_REQUIRED`
  message. SEC-13 (another group) also edits this page (`method="post"`, button disabled until
  ready): expect a textual conflict around the `<form>`; keep both.
- `apps/web/src/components/shell.tsx`: link «Sicurezza» in the side foot (staff only).
- `apps/web/e2e/demo-school.ts`: staff passwords written directly (copy of the seeded hash)
  instead of `POST /members` with `password`.
- `apps/api/src/scripts/seed-dev.ts`: the dev school has `secondFactorRoles: []`.
- `packages/client/src/paths.ts` regenerated (`pnpm --filter @registro/client generate`):
  regenerate again after merging other groups.
- Not touched: `apps/web/src/components/fields.tsx`, `ui.tsx` (only imported), `docs/gaps.md`,
  `docs/devlog.md`, `memory/current-task.md`.

## Behaviour changes to announce (also in `docs/deploy.md`)

1. Passwords an office chose stop signing in after migration 0290 (`403
   PASSWORD_RESET_REQUIRED` for whoever types them right). Each school presses «Invita chi non
   ha la password» (`POST /members/invitations`); the worker must send email. One office
   password in a thousand (round millisecond) is not recognised and stays valid.
   **Development databases**: the seeded users of an existing dev DB are invalidated too; run
   `pnpm --filter @registro/api seed:dev` again (it creates a new school and users).
2. Presidenza and offices with a password need the authenticator app (or SPID/CIE) in every
   existing school (column default). Until then they act only with their other roles; with no
   role left, `403 second_factor_required`. Schools change it in «Parametri».
3. SPID/CIE link by codice fiscale only. People registered without one get
   `401 tax_code_not_registered` until the office registers it; links made before SEC-1 save the
   code at the next sign-in.
4. `GET /me` now applies each school's rules (password disabled for roles, second factor) to
   `effectiveRoles`; before it used the defaults only.

## Tests run here

Own database `registro_test_sec_identity` on 5433 (worktree `.env`, not committed), migrated
with all 291 migrations. `TURBO_FORCE=true pnpm check`: domain 1026, db 301 (78 files), web 65,
client 15, api 1050 passed and 3 skipped of 1054 (one failure in that run,
`apps/api/src/student-plans/plan-4.e2e.test.ts`, is a pre-existing flake: a random plan id contained
«pdp»; green at the next run, the one of the commit hook). Lint, typecheck, layers, docs,
Dockerfile and publiccode green.

Web e2e (Playwright, API on 3302 and `next dev` on 3303, same database): desktop 84 of 85 (after
rerunning three that timed out on the first `next dev` compile, and the teacher tests that an
earlier version of the new test left with the second factor on) and
phone 4 of 4, including the new `apps/web/e2e/second-factor.e2e.ts` with `expectAccessible`.
The one failure, `admin.e2e.ts` «supplenze: la segreteria segna "firmato sul foglio"» (SUB-7),
is pre-existing: `getByRole('link', { name: 'Supplenze' })` also matches «Supplenze di oggi»
from SUB-9 (strict mode). Not fixed here (another group's test). With `next dev` the Next 16.4
upgrade notice (SEC-19) stops the server once; starting it again works.

## Known gap left for SEC-16

`ClientTokenGuard` (OAuth tools) re-reads roles with the consent's sign-in method but not the second factor; see the last open item of `docs/tasks/SEC-4.md`. Not changed here to avoid colliding with the SEC-16 group on that file.

## Adversarial review (second agent, same branch)

Commit `fix(auth): …` after the three of the builder. No migration.

- **SEC-4, bootstrap**: a password-only session could set up the first authenticator app, so a
  stolen password bound the attacker's phone. Now `/two-factor/enable` from a password-only
  session needs the mark `second-factor-enrollment-<userId>` in `auth_verifications`, written by
  `onPasswordReset` (the invitation link) for three days and spent by the first app; otherwise
  `403 SECOND_FACTOR_ENROLLMENT_LINK_REQUIRED`. New `POST /me/second-factor/enrollment-link`
  (`{ queued }`) queues an `invitation` to oneself; button in `/sicurezza`. Password-only sessions
  also get `403 SECOND_FACTOR_SESSION_REQUIRED` on `get-totp-uri`, `generate-backup-codes`,
  `disable` (a session opened before the app could read its key). Rule:
  `secondFactorChangeRefusal` in `packages/domain/src/sign-in.ts`.
  **Other groups' tests** that call `/two-factor/enable` after `choosePassword()` get the 403:
  follow the invitation (as `second-factor.e2e.test.ts` does) or open a SPID session.
  `apps/web/e2e/demo-school.ts` writes the mark next to the password, as the link would.
- **SEC-1**: an identity linked before SEC-1 by email to person V, whose codice fiscale belongs
  to registered person U, signed in as V (Better Auth picks the owner of the link). Now the link
  to V is removed (`identity.unlink`, `tax_code_of_another_person`) and U signs in.
- **SEC-2**: `/change-password` by the person (SPID/CIE session) now clears
  `password_invalidated_at`; before, their own new password was refused.
- The invitation email text now also mentions the second factor (`apps/api/src/worker/email.ts`).
- `packages/client/src/paths.ts` regenerated again.
