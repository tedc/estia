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

Own database `registro_test_sec_identity` on 5433 (worktree `.env`, not committed). Counts in
the final report of the agent.

## Known gap left for SEC-16

`ClientTokenGuard` (OAuth tools) re-reads roles with the consent's sign-in method but not the second factor; see the last open item of `docs/tasks/SEC-4.md`. Not changed here to avoid colliding with the SEC-16 group on that file.
