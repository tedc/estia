# INTEGRATION-NOTES: TOOL-2 («Supplenze»), on top of TOOL-0

Branch `worktree-wf_8bebf0b9-45c-4`. It starts with a merge of the TOOL-0 branch
(`worktree-wf_8bebf0b9-45c-1`, reviewed). Its notes are below, unchanged except for the migration number. Not
edited, as asked: `docs/gaps.md`, `docs/devlog.md`, `memory/current-task.md` (the integrator adds
the devlog line, closes TOOL-0 and TOOL-2 in the gaps and updates the current task).

## Migration: TOOL-0's 0286 is now 0289

When TOOL-0 was merged here, `0286_tool_0_client_scopes` clashed with main's `0286_ord_2_school_levels`,
`0287` and `0288` (SUB-9). In the merge commit:

- the SQL was renamed to `packages/db/drizzle/0289_tool_0_client_scopes.sql` (same content);
- `packages/db/drizzle/meta/0289_snapshot.json` was made from main's `0288_snapshot.json` with only
  the `api_clients_scopes_check` value changed, `prevId` = 0288's id;
- the journal got entry 289; main's `0286_snapshot.json` and journal entries were kept.

No migration was run here (no database). Before merging, run
`pnpm --filter @registro/db db:generate` once: it must say there is nothing to generate. TOOL-2
adds **no migration**.

## What TOOL-2 adds

- **Engine, shared** (`packages/domain/src/cover-day.ts`, new, exported from the index):
  `coverDay()` gives the cover of a day from plain data (timetable, teachers, hours at disposal with
  the school's types, absences, classes away, choices, criteria, options, plesso). It uses the
  register's `rankCandidates`, `coverReasons`, `contestedHours`, `anticipations` and
  `classDayChanges`. Three pieces moved out of `CoverService.dashboardIn` so both use them:
  `teacherHourState`, `coTeacherCovers`, `hourPosition`. Tests: `cover-day.test.ts`, including the
  case of `cover.e2e.test.ts` with the same expected result.
- **API** (`apps/api/src/client-access/`):
  - `client-cover.controller.ts` and `client-cover.service.ts` (new): `GET /client/cover?date=&campusId=`
    returns `CoverDashboardSchema` from `dashboardIn`. It needs `substitutions.read` and a presidenza
    role, and is audited as `client.cover.read`.
  - `mayConnectTool` / `PRESIDENZA_TOOL_SCOPES` in `packages/domain/src/client-access.ts`: the
    presidenza (with no teaching post) may consent to, and keep using, «Supplenze» only. A teacher
    may still use any tool. Consent and authorize check this after the scopes are read; the guard
    checks it on every call. The error code is still `teaching_role_required`.
  - New e2e: `tool-2.e2e.test.ts`. Not run here, because there is no database.
- **Web**: `/collega` lets the presidenza through to the API check: `!can.teacher && !can.presidenza`.
- **Client**: `packages/client/src/paths.ts` regenerated, adding `/client/cover`.
- **App** `apps/supplenze` (filled):
  - `apps/supplenze/src/school.ts`: reads the timetable CSV with the register's rules (`TIMETABLE_COLUMNS`, plus
    optional `sostegno` and `aula`) and the school JSON (`estia-supplenze-scuola` v1).
  - `apps/supplenze/src/day.ts` and `apps/supplenze/src/work.ts`: the day of work.
  - `apps/supplenze/src/sample.ts`: an invented school with 12 classes, 31 teachers and 2 plessi.
  - `src/app/*`: the dashboard, the school panel (criteria order, type order, moves, signature
    column), the print sheets and `register-cover.ts`.
  - Work file version 2; files of version 1 open migrated.
  - Unit tests: `work.test.ts` and `tool.test.tsx`.
  - Playwright: `apps/supplenze/e2e/alone.e2e.ts` runs on the static build, with axe. `apps/supplenze/e2e/connected.e2e.ts` and
    `playwright.connected.config.ts` need the dev database.
- **Docs**:
  - `docs/api.md`: the route, plus who may consent.
  - `docs/decisions.md`: a new entry for 2026-11-20, and the merge note.
  - `docs/architecture.md`: the «Strumenti separati» line.
  - `apps/supplenze/AGENTS.md`.
  - `docs/compliance/audit-accessibilita-2026-11-20.md`: one cited path changed from
    `.demo-school.json` (gitignored, so `docs:check` failed on a clean checkout of main) to
    `demo-school.ts`.

## Shared files touched by TOOL-2

| File                                                | Change                                                                  |
|-----------------------------------------------------|-------------------------------------------------------------------------|
| `apps/api/src/cover/cover.service.ts`               | uses `teacherHourState`, `coTeacherCovers`, `hourPosition` (same logic) |
| `apps/api/src/app.module.ts`                        | `ClientCoverController`, `ClientCoverService`                           |
| `apps/api/src/client-access/client-token.guard.ts`  | `mayConnectTool` instead of «teaching only»                             |
| `apps/api/src/client-access/api-clients.service.ts` | consent and authorize: `requireConnector` after the scopes              |
| `packages/domain/src/client-access.ts`, `index.ts`  | `mayConnectTool`, `PRESIDENZA_TOOL_SCOPES`; `cover-day` exported        |
| `apps/web/src/app/(app)/collega/page.tsx`           | the presidenza reaches the consent                                      |
| `packages/client/src/paths.ts`                      | regenerated                                                             |
| `pnpm-lock.yaml`                                    | supplenze: `@registro/domain`, `zod`, Playwright, axe, tsx              |

## How to run

```sh
pnpm install
pnpm --filter @registro/supplenze dev                 # http://localhost:3011, «Carica i dati di esempio»
pnpm --filter @registro/supplenze test                # unit tests of the app
pnpm --filter @registro/supplenze build               # static site in apps/supplenze/out (retry once if Next stops on its security notice)
pnpm --filter @registro/supplenze e2e                 # serves out/ on 3221, Playwright + axe, no database
pnpm --filter @registro/supplenze e2e:register        # API 3201, web 3200, tool 3222: needs the dev database
```

## Checks run here

These passed: `pnpm lint` (warnings only, as on main), `pnpm typecheck` (15 tasks), `pnpm test`
(database suites skipped), `pnpm layers`, `pnpm docs:check`, `site:check`, `docker:check`,
`publiccode:check`, `next build` of supplenze, and `apps/supplenze/e2e/alone.e2e.ts` (2/2, axe has no serious or
critical issue on the start page, the day, the school panel, help and privacy). The static server
on 3221 stopped with the test.

**Not run**, because they need the database:
- `apps/api/src/client-access/tool-2.e2e.test.ts`;
- `apps/api/src/client-access/prv-2.e2e.test.ts`: the consent now checks the redirect and scopes
  before the role, so a parent with a bad redirect would get 400, not 403. The existing case uses
  a valid redirect and still expects 403;
- the cover e2e suites after the `cover.service.ts` refactor;
- `apps/supplenze/e2e/connected.e2e.ts`.

## Risks and open points

- **Proposals not done.** `substitution_proposals.write` opens no route yet. Connected, the tool
  reads the register's dashboard and sends the person to «Nomina nel registro»
  (`/segreteria/supplenze?data=`). Proposals need a table (a migration), routes and a «conferma»
  in the dashboard. That would be a new card.
- **Standalone does not have all of the register's data.** Without a register the tool cannot
  know:
  - other commitments (`teacherBusy`: meetings and so on);
  - followed students (PEI);
  - trips as register events;
  - the school calendar (closed days).
  Classes away and absences are entered by hand. The rest is the same engine.
- **Domain imports in the browser.** The tool imports domain files by path (`@registro/domain/src/…`),
  because the index pulls in `node:crypto`. If a domain file the tool uses starts importing
  `node:*`, the tool build breaks (loudly).
- **The presidenza can now connect «Supplenze».** This changes the security boundary of PRV-2.
  The ATA profiles and the office are not included. Who gets the dashboard outside the register
  should be decided by the human.
- **The desk sheet of the tool** has no «classe vigilata da»: that mark lives in the register
  (SUB-9).
- **Labels are copied.** The reason and criterion labels are a copy of the web's
  (`apps/supplenze/src/labels.ts`). They are UI text, not rules.
- **Next.js.** `next build` stopped once on Next's security notice about 16.4.2 and passed on the
  retry. The notice asks to run `next upgrade --agent=security`; that is not done here and is the
  human's call.

---

## Adversarial review of TOOL-2 (second agent, 20/11)

Checked against `docs/tasks/TOOL-2.md`: static build, `alone.e2e.ts` headless on ports 3231-3233
(2/2, axe WCAG 2.1 AA clean in light and dark, every control reachable by Tab with a visible
focus), look against `~/Sites/teachers-table/assets/style.css` (read only: same bordeaux, ink and
lines, the row grid hour · class · absent · candidates, chips, contested/uncovered colours; no
code or data copied, the invented names only share common surnames), API refactor read line by
line against the old inline code (same logic), `/client/cover` scope + role + audit.

Fixed (one commit on this branch):

- **Stale choices kept acting** (`packages/domain/src/cover-day.ts`): after an absence was
  narrowed or a class marked away, its old choice still held the substitute out of the other
  candidates of that hour and still moved the class (late entry / early exit). `coverDay` now
  counts only the choices on hours still to cover. Domain test added.
- **«Chi è a disposizione» listed a teacher already given a cover in that hour**
  (`apps/supplenze/src/day.ts` `freeByHour`); it also used its own absence-span rule instead of
  the domain `absenceCovers`. Both fixed, unit test added.
- **Monthly substitution counts** counted stale choices of earlier days; they now count the hours
  the engine shows as covered.
- Italian: «ad Alberto», not «a Alberto» (`toWhom` in `labels.ts`); the accessible name of a
  candidate starts with the visible name («Laura Testa: assegna la supplenza…», WCAG 2.5.3).

Left open (not fixable here without a migration or a database):

- **Proposals to the register** (`substitution_proposals.write`): the consent asks for the scope
  but no route uses it. Needs a table, a route and a confirm step in `/segreteria/supplenze`:
  a card of its own. Until then the consent text promises more than the tool does.
- **`coverDay` and `CoverService.dashboardIn` share the rules but not the loop**: the order of the
  steps is written twice (DB version and plain-data version). A later refactor could have the API
  build a `CoverDayInput` and call `coverDay`; it needs the database suites to be safe.
- Not run here (no database): `tool-2.e2e`, the cover e2e suites after the refactor, `prv-2.e2e`,
  `apps/supplenze/e2e/connected.e2e.ts`.
- `next build` stops at random on Next's security notice for 16.4.2 (retry passes); the upgrade it
  suggests was not run: a decision for the human.

# TOOL-0 notes (merged here)

Branch `worktree-wf_8bebf0b9-45c-1`. Not edited, as asked: `docs/gaps.md`, `docs/devlog.md`,
`memory/current-task.md` (the integrator adds the devlog line, closes TOOL-0 in the gaps and
updates the current task).

### What is new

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

### Shared files changed

| File                                                                 | Change                                                                                     |
|----------------------------------------------------------------------|--------------------------------------------------------------------------------------------|
| `apps/web/src/app/globals.css`                                       | keeps tokens, base, shell, page head; the rest split (see below)                           |
| `apps/web/src/app/screens.css` (new)                                 | the screens part of the old globals.css (from «Tags and numbers» on)                       |
| `apps/web/src/app/layout.tsx`                                        | imports `globals.css`, `@registro/ui/controls.css`, `@registro/ui/blocks.css`, `screens.css` |
| `apps/web/src/components/ui.tsx`, `fields.tsx`, `toast.tsx`          | re-export from `@registro/ui`; `Avatar`, `GradeChip`, `Dots` stay in the web               |
| `apps/web/next.config.ts`, `apps/web/package.json`                   | `@registro/ui` dependency and `transpilePackages`                                          |
| `apps/web/src/app/(app)/segreteria/parametri/client-access-block.tsx`| «Strumento» choice (Verifica/Supplenze/Orario/altro) pre-checks the scopes of its kind     |
| `apps/web/src/lib/format.ts`                                         | labels of the 4 new scopes, `TOOL_KIND_LABELS`                                             |
| `packages/domain/src/client-access.ts`                               | 4 new `CLIENT_SCOPES` (appended), `TOOL_KINDS`, `TOOL_SCOPES`                               |
| `packages/contracts/src/client-access.ts`                            | same lists, `ClientMeSchema`                                                               |
| `packages/db/src/schema/client-access.ts`                            | wider `api_clients_scopes_check`                                                           |
| `apps/api/src/client-access/client-api.*.ts`                         | `GET /client/me`, `POST /client/disconnect` (audited, `client_grant.disconnect`)           |
| `apps/api/src/client-access/prv-2.e2e.test.ts`                       | one case for me/disconnect and per-tool scopes                                             |
| `apps/api/src/common/vocabulary.test.ts`                             | `TOOL_KINDS` domain = contracts                                                            |
| `packages/client/src/paths.ts`                                       | regenerated (`pnpm --filter @registro/client generate`)                                    |
| `.dependency-cruiser.cjs`                                            | rules `ui-stands-alone`, `tool-kit-below-tools`, `tools-only-through-api`, `tools-stand-apart` |
| `docker/api/Dockerfile`, `docker/web/Dockerfile`                     | copy the new manifests (frozen lockfile); web copies `packages/ui` sources                 |
| `docs/architecture.md`, `AGENTS.md`, `apps/web/AGENTS.md`, `docs/decisions.md` | layers, «Strumenti separati», map, decision entry                                 |
| `turbo.json`, `.gitignore`, `biome.json`                             | `out/**` as build output, ignored                                                          |
| `pnpm-lock.yaml`                                                     | the new workspace packages                                                                 |

### Migration

`packages/db/drizzle/0289_tool_0_client_scopes.sql` (+ `packages/db/drizzle/meta/0289_snapshot.json`, journal): drops
and re-adds `api_clients_scopes_check` with the 6 scopes; only wider, existing rows pass. Not
applied here. **Number clash risk**: if another branch also adds 0286, regenerate this one after
merging theirs (`pnpm --filter @registro/db db:generate --name tool_0_client_scopes`, then re-add
the comment line), never edit a merged migration.

### How to run

```sh
pnpm install
pnpm --filter @registro/orario dev            # http://localhost:3012, works with no register
pnpm --filter @registro/orario build          # static site in apps/orario/out
node scripts/serve-static.mjs apps/orario/out 3212
pnpm --filter @registro/orario e2e            # needs the dev database + .env (see below)
```

### Checks run here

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

### Risks and open points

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

### Adversarial review (second agent)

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
