# INTEGRATION-NOTES: TOOL-1 («Orario», the timetable generator alone and with the register)

Branch `worktree-wf_8bebf0b9-45c-5`, built on TOOL-0 (`worktree-wf_8bebf0b9-45c-1`, merged in
commit `273f3f5`). Not edited, as asked: `docs/gaps.md`, `docs/devlog.md`,
`memory/current-task.md`. The integrator adds the devlog line, closes TOOL-0 and TOOL-1 in the gaps
and updates the current task. The TOOL-0 notes follow below, unchanged except for the migration
number.

## Merge of TOOL-0 and the migration number

- TOOL-0's migration clashed with main (`0286_ord_2_school_levels`, `0287`, `0288` already
  there). In the merge commit it is **renumbered by hand to 0289**:
  `packages/db/drizzle/0289_tool_0_client_scopes.sql` (same SQL, one comment line added), journal
  entry `idx 289`, `packages/db/drizzle/meta/0289_snapshot.json` = main's 0288 snapshot with only
  the wider `api_clients_scopes_check` and new `id`/`prevId`. Main's `0286_snapshot.json` and
  journal were kept. `drizzle-kit` was not run (no database here): run
  `pnpm --filter @registro/db db:generate` once on the integration branch and check it says
  «No schema changes»; if it does not, regenerate 0289 from the schema there.
- `docs/decisions.md`: both 20/11 entries kept (SUB-9 from main, TOOL-0), the TOOL-0 one now says
  «migrazione 0289».
- `docs/compliance/audit-accessibilita-2026-11-20.md` (from main) cited the gitignored
  apps/web/e2e/.demo-school.json in backticks: `pnpm docs:check` fails in any fresh checkout.
  The path is now plain text.

TOOL-1 itself has **no migration**.

## What is new (TOOL-1)

- `packages/domain/src/timetable-workbook.ts` (new): the work of the tool with names (settings,
  campuses, classes, subjects, teachers with days off / hours away / most hours / most gaps /
  wishes, rooms with campus, posts, parallel sets, the timetable kept by teaching posts, locked
  hours); `prepareWorkbook` (on top of the register's `prepareSolverInput`), `workbookProblems`,
  `classLoads`, `timetableGrid` (per class/teacher/room), sheets in and out (posts sheet, teachers
  sheet, `classe;giorno;ora;materia;docente;aula`), `workbookFromRegister`, `draftHoursOf`,
  `placementsFromDraftHours` + `describeDraftHoursProblem` (the register side of a sent draft).
- `packages/domain/src/timetable-solver.ts`: three optional rules, additive in types and enums:
  `SolverTeacher.maxGapsPerDay` (hard, violation `teacher_gaps_over`), campuses
  (`SolverClass.campusId`, `SolverRoom.campusId`, `SolverInput.campusTravelSlots`; violation
  `campus_travel`, setup problem `room_other_campus`), time budget (`timeBudgetMs`, `clock`,
  `onProgress`; `SolverResult.search = { moves, stoppedBy }`). Without them the generator gives
  the same timetables as before (all existing solver tests unchanged and green).
- `packages/domain/src/timetable-drafts.ts`: Italian descriptions of the new violation and setup
  kinds.
- `packages/domain/src/client-access.ts`: `SCOPE_CAPABILITY` and `mayGrantScopes`: who may give
  each scope. Timetable scopes need `register.admin` (the office), assessments and substitutions
  still `teaching`.
- `packages/contracts/src/client-timetable.ts` (new): `ClientTimetablePlanningSchema`,
  `SendTimetableDraftSchema`, `SentTimetableDraftSchema`.
- `apps/api/src/client-access/client-timetable.service.ts` (new): `GET /client/timetable/planning`
  (`timetable.read`; the register's `readPlanning` + readiness + years + campuses of the classes)
  and `POST /client/timetable/drafts` (`timetable_proposals.write`; checks the hours against the
  register's own prepared input, re-evaluates the rules, inserts a `timetable_drafts` row with
  status `done`; publishing stays with the presidenza). Both audited
  (`client.timetable_planning.read`, `client.timetable_draft.create`, no names in details).
- `apps/api/src/client-access/tool-1.e2e.test.ts` (new, needs the test database).
- `apps/orario`: the whole app (see `apps/orario/AGENTS.md`): data and constraints editor,
  sample school button, generator in a Web Worker with progress / stop / time budget, report
  (violations, costs, wishes), timetable per class/teacher/room, swap two hours (refused with the
  reason when it breaks a hard rule), lock hours (kept on regeneration), print every class /
  teacher / room one per page, sheets in (CSV/xlsx) and out, JSON file v2 with migration from v1,
  register tab (read data of a year, send as draft). Names of the register's teachers stay in the
  page only (`apps/orario/src/lib/register-names.ts`).

## Shared files changed (TOOL-1)

| File                                                  | Change                                                                                       |
|-------------------------------------------------------|----------------------------------------------------------------------------------------------|
| `apps/api/src/app.module.ts`                          | `ClientTimetableService` among the providers (one line + import)                             |
| `apps/api/src/client-access/client-api.controller.ts` | the two `/client/timetable/…` routes                                                         |
| `apps/api/src/client-access/client-token.guard.ts`    | `mayGrantScopes` instead of «must be a teacher»; new code `client_role_required`             |
| `apps/api/src/client-access/api-clients.service.ts`   | consent and authorize check the scopes' holder; the office may list its grants               |
| `apps/web/src/app/(app)/collega/page.tsx`             | no «Solo un docente» gate: the API refuses with its message when needed                      |
| `packages/domain/src/index.ts`                        | exports `timetable-workbook`                                                                 |
| `packages/contracts/src/index.ts`                     | exports `client-timetable`                                                                   |
| `packages/client/src/paths.ts`                        | regenerated (`pnpm --filter @registro/client generate`), only additions                      |
| `apps/orario/package.json`, `next.config.ts`          | `@registro/domain`, `zod`, `read-excel-file` (versions already in the lockfile); `e2e:alone` |
| `apps/orario/e2e/connect.e2e.ts`                      | signs in as the office (timetable scopes), reads the register's data                         |
| `pnpm-lock.yaml`                                      | the three dependencies of `apps/orario`                                                      |
| `docs/architecture.md`, `docs/decisions.md`           | «Orario» in «Strumenti separati»; decision entry of 20/11 (TOOL-1)                           |

## How to run

```sh
pnpm install
pnpm --filter @registro/orario dev               # http://localhost:3012, alone
pnpm --filter @registro/orario test              # unit tests (sample generates with 0 violations)
pnpm --filter @registro/domain test              # solver, workbook round trip file → timetable → file
pnpm --filter @registro/orario e2e:alone         # static build served on :3230 (E2E_ALONE_PORT), axe
pnpm --filter @registro/orario e2e               # with the dev register and database (not run here)
```

## Checks run here

lint, typecheck, unit tests of every package (database suites skipped: no database in this
worktree), `pnpm layers`, `pnpm docs:check`, and the Playwright e2e alone (2 tests, green, on
port 3230/3231, server stopped at the end). Not run: `tool-1.e2e.test.ts`, `prv-2.e2e.test.ts`,
the connected e2e of `apps/orario` (need the database).

## Risks

- **Who may connect changed** (from TOOL-0): a teacher can no longer give the timetable scopes,
  and a grant for them stops working if the person loses `register.admin`. A school that had
  registered «Orario» and connected it as a teacher during TOOL-0 testing has to connect again
  as office staff. Supplenze (TOOL-2) still needs a teacher until that card decides
  (`SCOPE_CAPABILITY`).
- **Drafts from the tool** show in the register's draft list like the generated ones, with the
  person as «requested by»; that the tool sent them is only in `audit_log`. The tool's `seed` and
  `iterations` are stored for the list; `iterations` must be ≥ 1000 (check of the table).
- **The register re-prepares the input** at send time: if the register's data changed after the
  tool read them, the hours that are no longer lessons are refused with a message («rileggi i
  dati e rigenera»). The tool-only rules (most gaps, campus travel) are not in the register's
  input, so the register's own check is the authority and may differ from the tool's report.
- **CSV export for the register's import**: one row per teaching post and hour; the register's
  import accepts one row per class and hour, so co-teaching and parallel lessons inside one class
  are refused there (send as draft instead). Teachers are matched by email: without emails the
  file carries names.
- **Next.js 16.4.2** stops the first `next build` with a security notice and passes on the
  second; `playwright.alone.config.ts` builds twice when needed. The upgrade of Next is not done
  (as in TOOL-0): the human decides it.
- `apps/orario` imports `@registro/domain/src/<file>` (never the index, which pulls `node:crypto`).
- Biome warnings grew (non-null assertions in the solver, as in the rest of that file); no errors.

## Review of TOOL-1 (20/11, adversarial)

Checked against `docs/tasks/TOOL-1.md`: lint, typecheck, unit tests, `pnpm layers`,
`pnpm docs:check` green; the Playwright e2e alone green on port 3232 (server stopped). The
database suites and the connected e2e still not run (no database here). Fixed on this branch:

- `apps/orario/src/work-file.ts`: the file schema repeated the kinds of the domain (profiles,
  wishes, posts) as literal lists; it now uses `SCHOOL_PROFILES`, `WISH_KINDS`,
  `WORKBOOK_POST_KINDS`, so a kind added in `packages/domain` does not make files refused here.
  `data-editor.tsx` keeps only the Italian labels, typed by the domain's kinds.
- `apps/orario/src/components/files-panel.tsx`: the import pickers and the export buttons had the
  same accessible name («Foglio delle cattedre», «Foglio dei docenti»); the exports are now
  «Esporta il foglio …», so a screen reader tells them apart.
- `apps/orario/e2e/generator.alone.ts`: the hours of the grid are chosen with the keyboard
  (Enter, Space), and the posts and teachers sheets go out and back into a new work that then
  has complete data (axe there too).

Left open (not bugs of this card, for the integrator or later cards):

- «Ferma» drops the run: the best timetable found so far is not kept.
- A lesson cannot be moved by hand into a free hour of the class (only swaps, as in the
  register's `swapHours`).
- The progress bar counts moves, not the time limit: with a short limit it stops before 100%.
- Opening a file over unsaved work asks with `window.confirm` (TOOL-0 `SavePanel`), not with the
  accessible `Dialog` of `packages/ui`.
- No old tool is named as the visual reference of «Orario» (the plan names one only for Verifica
  and Supplenze): its look follows the TOOL-0 frame.
- The sample school's names were checked against `teachers-table`: none appears there.

---

# INTEGRATION-NOTES: TOOL-0 (the base of the tools)

Branch `worktree-wf_8bebf0b9-45c-1`. Not edited, as asked: `docs/gaps.md`, `docs/devlog.md`,
`memory/current-task.md` (the integrator adds the devlog line, closes TOOL-0 in the gaps and
updates the current task).

## What is new

- `packages/ui` (L1): `fields.tsx` and `toast.tsx` moved from `apps/web/src/components/` (git
  rename), the generic blocks of `ui.tsx` copied to `blocks.tsx`; CSS `controls.css` (buttons and
  form controls, lines 519-968 of the old `globals.css`) and `blocks.css` (callout, empty state,
  dialog, toast, skeleton, stepper, `.sr-only`), plus `tokens.css` and `base.css` for the tools.
- `packages/tool-kit` (L1): config (`parseToolConfig`), PKCE, connect/finish/disconnect with the
  register, safe return, versioned JSON files and browser copy, Google Drive (`drive.file`), the
  React frame (`ToolWorkspace`, `SavePanel`, `RegisterPanel`, `ConnectedPage`, `HelpPage`,
  `PrivacyPage`) and `frame.css`.
- `apps/orario` (the template), `apps/supplenze`, `apps/verifica`: Next.js 16, `output: 'export'`,
  pages `/`, `/aiuto/`, `/privacy/`, `/collegato/`; dev ports 3012, 3011, 3010; `.env.example`
  each; `apps/orario/e2e/` with the connect/disconnect e2e.
- `scripts/serve-static.mjs`: serves an `out/` folder (preview and e2e; no dependencies).
- `.opencode/commands/nuovo-strumento.md`, AGENTS.md (+ CLAUDE.md symlink) for each new package/app.

## Shared files changed

| File                                                                           | Change                                                                                         |
|--------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------|
| `apps/web/src/app/globals.css`                                                 | keeps tokens, base, shell, page head; the rest split (see below)                               |
| `apps/web/src/app/screens.css` (new)                                           | the screens part of the old globals.css (from «Tags and numbers» on)                           |
| `apps/web/src/app/layout.tsx`                                                  | imports `globals.css`, `@registro/ui/controls.css`, `@registro/ui/blocks.css`, `screens.css`   |
| `apps/web/src/components/ui.tsx`, `fields.tsx`, `toast.tsx`                    | re-export from `@registro/ui`; `Avatar`, `GradeChip`, `Dots` stay in the web                   |
| `apps/web/next.config.ts`, `apps/web/package.json`                             | `@registro/ui` dependency and `transpilePackages`                                              |
| `apps/web/src/app/(app)/segreteria/parametri/client-access-block.tsx`          | «Strumento» choice (Verifica/Supplenze/Orario/altro) pre-checks the scopes of its kind         |
| `apps/web/src/lib/format.ts`                                                   | labels of the 4 new scopes, `TOOL_KIND_LABELS`                                                 |
| `packages/domain/src/client-access.ts`                                         | 4 new `CLIENT_SCOPES` (appended), `TOOL_KINDS`, `TOOL_SCOPES`                                  |
| `packages/contracts/src/client-access.ts`                                      | same lists, `ClientMeSchema`                                                                   |
| `packages/db/src/schema/client-access.ts`                                      | wider `api_clients_scopes_check`                                                               |
| `apps/api/src/client-access/client-api.*.ts`                                   | `GET /client/me`, `POST /client/disconnect` (audited, `client_grant.disconnect`)               |
| `apps/api/src/client-access/prv-2.e2e.test.ts`                                 | one case for me/disconnect and per-tool scopes                                                 |
| `apps/api/src/common/vocabulary.test.ts`                                       | `TOOL_KINDS` domain = contracts                                                                |
| `packages/client/src/paths.ts`                                                 | regenerated (`pnpm --filter @registro/client generate`)                                        |
| `.dependency-cruiser.cjs`                                                      | rules `ui-stands-alone`, `tool-kit-below-tools`, `tools-only-through-api`, `tools-stand-apart` |
| `docker/api/Dockerfile`, `docker/web/Dockerfile`                               | copy the new manifests (frozen lockfile); web copies `packages/ui` sources                     |
| `docs/architecture.md`, `AGENTS.md`, `apps/web/AGENTS.md`, `docs/decisions.md` | layers, «Strumenti separati», map, decision entry                                              |
| `turbo.json`, `.gitignore`, `biome.json`                                       | `out/**` as build output, ignored                                                              |
| `pnpm-lock.yaml`                                                               | the new workspace packages                                                                     |

## Migration

`packages/db/drizzle/0289_tool_0_client_scopes.sql` (+ `packages/db/drizzle/meta/0289_snapshot.json`, journal): drops
and re-adds `api_clients_scopes_check` with the 6 scopes; only wider, existing rows pass. Not
applied here. **Number clash risk**: if another branch also adds 0286, regenerate this one after
merging theirs (`pnpm --filter @registro/db db:generate --name tool_0_client_scopes`, then re-add
the comment line), never edit a merged migration.

## How to run

```sh
pnpm install
pnpm --filter @registro/orario dev            # http://localhost:3012, works with no register
pnpm --filter @registro/orario build          # static site in apps/orario/out
node scripts/serve-static.mjs apps/orario/out 3212
pnpm --filter @registro/orario e2e            # needs the dev database + .env (see below)
```

## Checks run here

`pnpm lint` (no errors; warnings are pre-existing), `pnpm typecheck` (15 packages), `pnpm test`,
`pnpm layers`, `pnpm docs:check`, `site:check`, `docker:check`, `publiccode:check`: green. DB
suites skipped (no database in this worktree). `next build` of the web and of the three tools:
green. Headless checks on the built orario (serve-static on 3212, stopped after): axe with no
serious/critical violation on the 4 pages, title kept in the browser after reload, «Salva su
file» downloads `orario-di-prova-<date>.json` and clears the warning, no console error. The web
CSS split was compared headless: old `globals.css` vs the new four sheets in order, computed
styles of ~169k synthetic elements (every literal className of the web, in 14 contexts, 8 tags):
0 differences outside fixed overlays; the overlays compared alone are identical too.

**Not run (needs the DB)**: the new case in `apps/api/src/client-access/prv-2.e2e.test.ts` and
`apps/orario/e2e/connect.e2e.ts` (API on 3201, web on 3200, tool on 3212: `apps/orario/e2e/start-tool.ts`
makes the demo school, registers «Orario» with `http://localhost:3212/collegato/`, starts the
tool with that `client_id`). The web e2e suite was not run either.

## Risks and open points

- The consent page `/collega` of the web still says the tool may see grades («A studenti e
  famiglie arriva solo il voto…») for every tool: make it depend on the scopes (TOOL-3 or a card).
- The consent and the Bearer guard accept teachers only (`teaching`): «Supplenze» for vice
  principals/office staff needs a decision (TOOL-2).
- The 4 new scopes have no `/client/…` routes yet (TOOL-1, TOOL-2): a school can grant them, they
  open nothing.
- `apps/web` keeps re-export shims (`apps/web/src/components/fields.tsx`, `ui.tsx`, `toast.tsx`) so the 200
  importing files did not change; the e2e helpers and docs keep working.
- `next build` printed a Next.js «security vulnerability, upgrade» notice (SecurityFatalError on
  the first run, then passes on retry): Next 16.4.2 is the repository's pinned version; no upgrade
  done here, it is the human's call.
- Tools use system fonts; the look of the old tools (fonts, the sheet of the composer, the
  dashboard of teachers-table) is for TOOL-4/TOOL-2. Only colours were taken as visual reference;
  nothing was copied from `~/Sites/verifiche` or `teachers-table`.
- Google sign-in was tested only with a fake `fetch` (no client id here).

## Adversarial review (second agent)

Checked: web components moved to `packages/ui` are the same code (only doc comments differ,
`Avatar`/`GradeChip`/`Dots` stay in the web); the web CSS split keeps every rule and declaration
(same 402 selectors, same lines once sorted; only the order changed, with the builder's
computed-style comparison covering it); web unit tests 61/61. PKCE: S256, random state checked
before anything else, pending request used once and dropped after 15 minutes, code removed from
the address, return only to a path of the tool, token only in sessionStorage. Google: scope
`drive.file` only, token in React state, client id from the environment. No secrets committed
(`.env.example` only has commented placeholders). Layers clean.

Fixed in `fix(tools): …` on this branch:
- **Tab keys per client.** `registro.connect.token` and `registro.connect.pending` were the same
  for every tool, so two tools on one origin (the GitHub Pages of one account: `/estia-orario`
  and `/estia-supplenze`) shared sessionStorage, and one tool picked up the other's token and
  showed «Collegato» with the wrong client and scopes. Now `registro.connect.token.<client_id>`
  (`tokenKey`, `pendingKey`); `currentConnection` and `forgetConnection` take the register.
- **Consent address under a path.** `new URL('/collega', webUrl)` dropped a path of the register
  (`https://scuola.it/registro` became `https://scuola.it/collega`); now `${webUrl}/collega`.
- **Consent text by scopes.** `/collega` told every tool «Non vedrà assenze …» and spoke of
  grades; a Supplenze tool reads the day's absences. The text now follows the scopes asked.

Still open: **migration 0286 clashes with main**, which already has `0286_ord_2_school_levels`,
`0287` and `0288` (SUB-9). Before merging, rebase on main and regenerate this migration as 0289
(SQL unchanged, new snapshot and journal entry); do not merge as is.
