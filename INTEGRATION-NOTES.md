# INTEGRATION-NOTES: TOOL-4 («Verifica»), on top of TOOL-0

Branch `worktree-wf_8bebf0b9-45c-3`. It contains the TOOL-0 branch (`worktree-wf_8bebf0b9-45c-1`,
merged first) and TOOL-4. Not edited, as asked: `docs/gaps.md`, `docs/devlog.md`,
`memory/current-task.md` (the integrator closes TOOL-0 and TOOL-4 in the gaps, adds the devlog
lines and updates the current task). The TOOL-0 notes follow, unchanged except the migration number.

## The merge of TOOL-0

- **Migration renumbered**: main already had `0286_ord_2_school_levels`, `0287`, `0288`. The
  TOOL-0 migration is now `packages/db/drizzle/0289_tool_0_client_scopes.sql` (same SQL),
  journal entry idx 289, `packages/db/drizzle/meta/0289_snapshot.json` = main's 0288 snapshot with
  only the `api_clients_scopes_check` value changed (new id, `prevId` = 0288). Main's
  `0286_snapshot.json` kept. Not run against a database: `drizzle-kit generate` should report no
  changes; check it once with the database up (`pnpm --filter @registro/db generate` or the
  usual check) before merging.
- `docs/decisions.md`: both 20/11 entries kept (SUB-9 and TOOL-0); the TOOL-0 entry now says 0289.
- `docs/compliance/audit-accessibilita-2026-11-20.md`: cited the file `.demo-school.json` of the web e2e, a
  gitignored file that exists only after a web e2e run, so `pnpm docs:check` failed on a fresh
  checkout. Now it cites `apps/web/e2e/demo-school.ts`, which writes it.

## What TOOL-4 adds

- `packages/test-paper` (new, **L0, no dependencies at all**, runs in the browser): model of a
  test (header, sections, choice incl. «solo le lettere», true/false, fill `[[word|alt]]`, match,
  order, open, formula), points, `problemsOf`, grading (linear through the pass mark or bands,
  step 1/½/¼; `writeGrade` writes «6½», «6+», «7-» with the scale), row A/B (seeded, stable),
  simplified version (exercises left out, 3 options, word box, hints), correction of anonymous
  papers («Elaborato N»), a small LaTeX for formulas (tree → MathML in the app), `**bold**`,
  `parsePaper`/`parseGrid`/`parseCorrectedPaper` for hand-edited files, an invented sample.
  23 unit tests; one checks every written grade against `parseGrade` of `packages/domain`
  (devDependency, tests only).
- `apps/verifica` filled: «Componi» (sheet in the middle as it prints, header edited on the
  sheet, panel of the selected exercise with move/duplicate/delete, «Aggiungi», sections, DSA
  layout: font, size, line spacing, letter spacing, points on/off; row A/B, simplified, «Con le
  soluzioni» with the points→grade table, «Stampa o salva in PDF» via the print stylesheet);
  «Correggi» (scale, line or bands, new paper per version, answers by letter/V-F/words/positions,
  manual points, table of papers with the proposed grade); «Manda al registro» (assessment of the
  agenda, students loaded into page memory only, manual matching, optional points, proposals).
  «Carica l’esempio» loads an invented test with three corrected papers. File format version 2
  with migration from version 1. Phone and iPad: the panel goes under the sheet below 900 px.
- **Inside the register** (ready for TOOL-3): with `NEXT_PUBLIC_REGISTER_SESSION_API_URL` the
  app uses the session (`GET /me/school`, `/me/agenda`, `/classes`, `/subjects`,
  `/classes/{id}/enrollments`, `/school/grade-scale-settings`), writes grades with `POST /grades`
  after a confirmation dialog, and attaches the paper with `POST /attachments` (`assessment`, PRV-1).

## Shared files changed

| File                                                  | Change                                                                                             |
|-------------------------------------------------------|----------------------------------------------------------------------------------------------------|
| `packages/contracts/src/client-access.ts`             | `ClientGradingSchema`, `ClientGrading` (additive)                                                  |
| `apps/api/src/client-access/client-api.controller.ts` | `GET /client/grading`                                                                              |
| `apps/api/src/client-access/client-api.service.ts`    | `grading()`: school scale + `keepPoints`, scope `grade_proposals.write`, audit `client.grading`    |
| `apps/api/src/client-access/prv-2.e2e.test.ts`        | one test for `/client/grading` (DB suite: not run here)                                            |
| `packages/client/src/paths.ts`                        | regenerated (`pnpm --filter @registro/client generate`): only `/client/grading` added              |
| `.dependency-cruiser.cjs`                             | rule `test-paper-is-pure`; header comment                                                          |
| `docs/architecture.md`, `AGENTS.md`                   | `packages/test-paper` in the tables; «Verifica» in «Strumenti separati»                            |
| `docs/decisions.md`                                   | entry «Verifica: le regole in packages/test-paper…» (20/11)                                        |
| `docs/tasks/TOOL-4.md`                                | «Fatto il 20/11» note with what remains                                                            |
| `docker/api/Dockerfile`, `docker/web/Dockerfile`      | copy `packages/test-paper/package.json` (frozen lockfile, `pnpm docker:check`)                     |
| `pnpm-lock.yaml`                                      | new workspace package, verifica deps (`@registro/client`, `@registro/test-paper`, Playwright, axe) |

No migration in TOOL-4.

## How to run

```sh
pnpm install
pnpm --filter @registro/test-paper test
pnpm --filter @registro/verifica test
pnpm --filter @registro/verifica dev      # http://localhost:3010, then «Carica l’esempio»
pnpm --filter @registro/verifica e2e      # builds out/ and serves it on :3230; no database
```

The e2e (`apps/verifica/e2e/verifica.e2e.ts`) runs two tests, both green here: alone (example,
header on the sheet, new exercise, row B order differs, simplified, key, print media hides
everything but the sheet, save to file, «Nuovo», reopen, correct a new paper, grade proposed, no
names in localStorage) and connected (a fake register answered inside the test by
`page.route`: consent redirect with the `state`, `/oauth/token`, `/client/me`, `/client/grading`,
assessments, students, the proposal body checked). axe (WCAG 2.1 AA, serious/critical) on the
composer, the panel, «Correggi» and the send panel.

## Risks and open points

- **Inside the register the grades are written, not proposed** (`POST /grades` after the
  dialog). `grade_proposals.grant_id` is NOT NULL, so session proposals would need a migration.
  The human should confirm this choice with TOOL-3; `apps/verifica/AGENTS.md` says it.
- **Session students**: `/classes/{id}/enrollments?date=` gives the whole class; for an
  assessment of a study group the teacher sees the whole class in the matching list.
- **Grade bands of the school** are not in the register yet: the teacher chooses them (starting
  values editable). The scale («+», «-») comes from the register when connected.
- **Attaching the paper from outside** is not possible (no scope for it): the panel says to save
  the file and attach it in the register.
- **Next 16.4.2 security notice** stops one `next build` out of two (already in the TOOL-0
  notes). The e2e web server retries the build once; the upgrade of Next is still to do (not done
  here: out of scope, and it touches every app).
- Not run: the API DB suites (incl. the new `/client/grading` test) and the real-register e2e.
- `Segmented` of `packages/ui` has no style in `packages/ui` (its `.tabs` CSS lives in the web):
  `apps/verifica/src/app/verifica.css` styles it for the tool. Worth moving to `blocks.css`.

## Adversarial review of TOOL-4 (second agent)

Checked against `docs/tasks/TOOL-4.md`: e2e headless on 3230 (2/2 green, before and after the
fixes), an extra headless pass (light and dark, desktop 1280 and phone 390, axe WCAG 2.1 AA on
composer, panel, key, «Correggi», phone: 0 violations of any impact; keyboard: «Modifica
l’esercizio N» opens the panel and moves the focus to its heading; no horizontal scroll on the
phone). No `innerHTML` anywhere (formulas are a tree turned into MathML elements). The sample and
the fake register use invented data; nothing from `teachers-table`. `STARTING_SCALE` repeats
`DEFAULT_GRADE_SCALE` of `packages/domain` but a test pins them equal, and `writeGrade` is
checked against `parseGrade`: no rule diverges. `GET /client/grading` needs the scope
`grade_proposals.write`, is audited, gives no personal data.

Fixed in `fix(verifica): …` on this branch:
- **Grades written twice inside the register.** In session mode («Registra i voti», `POST
  /grades`) the button stayed enabled after success, and a failure halfway left no trace of the
  grades already written: a second click or a retry wrote them again (acts that can only be
  annulled). Now they go one at a time (`sendOneByOne`, `apps/verifica/src/register-gateway.ts`,
  unit-tested), each paper written is marked «registrato» and leaves the list, its student leaves
  the choices. Proposals from outside were already safe (the API replaces pending ones).
- **The sheet squeezed on a laptop.** At 1280 px the save column, the panel and the canvas left
  the A4 sheet ~430 px wide: one or two words per line, nothing like the print. Below 1680 px
  saving and the register now go under the work, side by side, and the sheet keeps its 210 mm.
- **Scale «+»/«-» limited to 0, 0,25, 0,3, 0,5**: now every value the register accepts (0 to
  0,5 by 0,05), so a school's 0,2 is not lost when the teacher works alone.

Gaps left (unchanged from the builder's list): session mode writes grades, not proposals
(human/TOOL-3 decision); school grade bands do not exist in the register; no attach scope from
outside; study groups show the whole class inside the register; DB suites, the real-register
e2e and a session-mode e2e not run; Next 16.4.2 security notice (upgrade is the human's call).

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
