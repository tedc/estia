# Integration notes: group «audit» (SEC-10, SEC-11, SEC-15)

Branch `worktree-wf_3237a632-b7c-4`, from `8ab9a68`.

## Migrations (renumber on merge)

| File                                                            | What                                                     |
|-----------------------------------------------------------------|----------------------------------------------------------|
| `packages/db/drizzle/0289_sec_15_textbook_cap_motivations_guard.sql` | custom: `guard_cancellation` trigger on `textbook_cap_motivations` |
| `packages/db/drizzle/0290_sec_11_access_log.sql`                | generated: table `access_log`, 3 indexes on `audit_log` (`IF NOT EXISTS`) |
| `packages/db/drizzle/0291_sec_11_access_log_rls.sql`            | custom: RLS, grants and policies of `access_log`         |

After renumbering, update the path cited in `docs/deploy.md` (`0290_sec_11_access_log.sql`),
or `pnpm docs:check` fails. The snapshots `0289`-`0291` in `packages/db/drizzle/meta` must be regenerated in
order by whoever renumbers (only `0290` changes the schema).

## Shared files touched (small edits)

- `packages/domain/src/permissions.ts` and `packages/contracts/src/me.ts`: capability
  `audit.read` appended at the end (presidenza). Other groups may append capabilities too: keep
  both lists in the same order (`apps/api/src/common/vocabulary.test.ts`).
- `packages/domain/src/ids.ts`: prefix `accessEvent: 'ace'` appended.
- `packages/db/src/schema/index.ts` (export `access-log`), `packages/db/src/schema/audit.ts`
  (indexes), `packages/db/src/core-model.test.ts` (`access_log` in `GLOBAL_TABLES`).
- `apps/api/src/app.module.ts`: `AuditLogController`, `AuditLogService`.
- `apps/api/src/auth/auth.ts`: `databaseHooks` (session create/delete, account create) and
  Better Auth `hooks` (before and after); `apps/api/src/auth/routes.ts`: `toFetchRequest` sets
  `x-registro-client-ip` from `request.ip` (dropping the client's). The groups on sessions,
  identity and proxies (SEC-3, SEC-6, …) likely touch the same files: merge by hand. If SEC-3
  changes how the client address is resolved, `access_log.ip_address` follows `request.ip`.
- `apps/web/src/components/shell.tsx`: one nav item. `fields.tsx` and `ui.tsx` NOT touched.
- `package.json`: script `special-reads:check`, appended to `check`.
- `packages/client/src/paths.ts`: regenerated (`pnpm --filter @registro/client generate`);
  regenerate again after merging.
- Tests touched outside my modules: `apps/api/src/auth/spid-sign-in.e2e.test.ts` (one new
  case), `apps/api/src/worker/invitation.e2e.test.ts` (assertions on `password_set`).

## New audit actions (stable names)

`plan_need.read`, `disciplinary_measure.read`, `disciplinary_appeal.read`,
`discipline_acknowledgement.read`, `exemption.read`, `pfi_tutor.list`, `attachment.list`,
`audit_log.read`, `access_log.read`, each with `…_refused`; `attachment.download_refused`.
`health_note.read`, `student_plan.list` and `attachment.download` gained `details.studentId`
(additive).

`scripts/check-special-reads.mjs` fails `pnpm check` when `specialRelation()` sits inside an
`actions.read(...)`: code merged from other groups that adds such a read must use
`actions.recordedRead(...)`.

## Pre-existing issue found

On a fresh checkout `pnpm docs:check` fails: `docs/compliance/audit-accessibilita-2026-11-20.md`
cites `apps/web/e2e/.demo-school.json`, a gitignored file written by the web e2e. In this worktree
it exists locally (gitignored) so the check passes; on `main`/CI it will fail until the citation
is changed. Not fixed here (not my file).

## Test database

Own database `registro_test_sec_audit` on port 5433 (owner `registro`, CONNECT to
`registro_app`, `registro_auth`). The worktree `.env` (not committed) points every URL to it,
including `DATABASE_URL`, so the web e2e also ran there (API 3302, web 3303).

## Adversarial review (20/11)

- `0291_sec_11_access_log_rls.sql` edited in place (not merged yet): the SELECT policy now also
  requires the membership to be valid on the Italian day of the event. Before, a school saw the
  sign-ins of a person from before they arrived and after they left (a substitute now working in
  another school). Test in `packages/db/src/rls.test.ts`. If 0291 was already applied to a
  long-lived database, drop and recreate the policy there by hand (test databases are rebuilt).
- `GET /students/:id/plan-measures` now goes through `recordedRead`: new audit action
  `student_plan.measures_read_refused`; `student_plan.measures_read` gained `details.studentId`.
- `scripts/check-special-reads.mjs` also flags local wrappers of `specialRelation()` and an
  `actions` / `.read(` call split over lines.
