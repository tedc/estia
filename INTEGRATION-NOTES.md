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
