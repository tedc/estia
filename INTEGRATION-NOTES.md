# Integration notes: SUB-9 (cover sheet for the collaboratori scolastici)

Branch of this worktree, one commit. Nothing was run against any database: no migration was
applied, DB-backed suites were skipped (no `TEST_*` variables in this worktree).

## Migrations (renumber after ORD-2 and DOC-1)

- `packages/db/drizzle/0284_sub_9_cover_sheet.sql`: generated; tables `cover_sheet_links` and
  `cover_supervisions`, four columns of `schools`.
- `packages/db/drizzle/0285_sub_9_cover_sheet_rls.sql`: custom; RLS, grants, `guard_cancellation`
  triggers, `GRANT UPDATE` of the four school columns.
- `packages/db/drizzle/meta/0284_snapshot.json`, `packages/db/drizzle/meta/0285_snapshot.json`,
  `packages/db/drizzle/meta/_journal.json`: drizzle-kit metadata.

Both are additive. If another branch also took 0284/0285, regenerate rather than hand-merge the
snapshots: drop these two migrations and snapshots and their journal entries, merge the schema
(`packages/db/src/schema/cover-sheet.ts`, the four `coverSheet*` columns at the end of
`packages/db/src/schema/schools.ts`, the export in `packages/db/src/schema/index.ts`), run
`pnpm --filter @registro/db exec drizzle-kit generate --name sub_9_cover_sheet` and
`--custom --name sub_9_cover_sheet_rls`, then paste the RLS file content back.

## Shared files touched (expect conflicts)

- `packages/domain/src/ids.ts` and `packages/contracts/src/common.ts`: prefixes `coverSheetLink: 'csl'`,
  `coverSupervision: 'cvg'` appended at the end (check no other branch took `csl`/`cvg`).
- `packages/domain/src/index.ts`, `packages/contracts/src/index.ts`, `packages/db/src/schema/index.ts`: one export line each.
- `packages/db/src/schema/schools.ts`: four columns after `planSignatureQuorum`.
- `apps/api/src/app.module.ts`: `CoverSheetController`, `CoverSheetPublicController`, `CoverSheetService`.
- `apps/api/src/school-settings/criteria.ts` (group `COVER_SHEET`, `coverSheetPolicyOfSchool`) and
  `school-settings.controller.ts` (`GET/POST school/cover-sheet-settings`).
- `apps/api/src/cover/cover.service.ts`: `dashboard()` now calls the new public
  `dashboardIn(tx, date, campusId)` (body unchanged, only moved out of the closure), plus
  `supervisionsOn()` and `uncovered[].supervision`. `packages/contracts/src/staff.ts`: optional
  nullable `supervision` on uncovered hours.
- `packages/client/src/paths.ts`: regenerated; regenerate again after merging
  (`pnpm --filter @registro/client generate`), the OpenAPI test fails otherwise.
- `apps/web/src/components/shell.tsx` (nav «Supplenze di oggi» for ATA roles),
  `apps/web/e2e/demo-school.ts` (new member `custode`, `assistantEmail`), `apps/web/AGENTS.md`,
  `docs/api.md`, `docs/data-model.md`, `docs/decisions.md`, `docs/tasks/SUB-9.md`.
- Not touched, as asked: `docs/gaps.md`, `docs/devlog.md`, `memory/current-task.md`
  (SUB-9 still to be marked there: points 1-5 done, point 6 = TOOL-2 open).

## E2E to run with the test database

```sh
docker compose up -d
pnpm --filter @registro/db exec vitest run src/cover-sheet.test.ts
pnpm --filter @registro/api exec vitest run src/cover-sheet src/cover src/school-settings
pnpm --filter @registro/web exec playwright test e2e/phone.e2e.ts e2e/admin.e2e.ts
```

- `apps/api/src/cover-sheet/cover-sheet.e2e.test.ts` uses **today** (Italy) and its weekday, because
  «vigilata da me» accepts only hours of today; it is skipped outside the fixture's year
  2026/27 (15/09/2026–31/08/2027). No bell times are written, so no hour is ever «past».
  It covers: the collaboratrice sees her plesso only (no absent names, kinds, notes, subjects,
  candidates), 403 on another plesso, cannot assign/resolve/read the dashboard/rotate links;
  profiles and scope from the settings; mark, conflict, cancel, seen on the dashboard; links
  off → 422, rotate, public open audited as system without the code, old code 404, settings off
  → 404, cancelled link → 404; covered hour shows the substitute and refuses the mark.
- `packages/db/src/cover-sheet.test.ts`: standing unique indexes, hash check, no update/delete,
  cross-school FKs, the new school columns writable by `registro_app`.
- Web: `phone.e2e.ts` adds the collaboratrice on the phone (`expectAccessible`, no side scroll) and
  the public page without code; `admin.e2e.ts` adds the presidenza saving the sheet settings.
  The demo school has no plessi, so the links of the plessi are not exercised in the browser; the
  dialog with URL and QR code needs a plesso (manual check suggested).

## Risks and review points

- The sheet recomputes the whole dashboard (`dashboardIn`) on each request: same cost as the
  dashboard; the authenticated page polls every 60 s, the public one every 120 s.
- Each public opening is one `audit_log` row (by design: «ogni apertura in audit_log»).
- `memberships.campus_id` null means «whole school»: an assistant without a plesso in a school
  with plessi sees every plesso. Documented in `docs/decisions.md`.
- The public rate limit is the existing one per address on `/public/` (in memory, per instance).
- Absent teachers' names are deliberately left out of this sheet (the presidenza's signature sheet
  keeps them); the card says «solo chi copre cosa».
