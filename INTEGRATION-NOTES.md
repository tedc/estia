# Integration notes: group «style» (A11Y-3, A11Y-4, A11Y-12, A11Y-18)

Branch `worktree-wf_171b0cea-daf-2`, from `main` at `b3bd87ea`. No migration, no change to the
API contracts. The integrator updates `docs/gaps.md`, `docs/devlog.md` and
`memory/current-task.md` (not touched here).

## A11Y-3: visible focus and control contrast

Most of the code now lives in `packages/ui/src/styles/controls.css`, so the tools get the fix too.

1. In the base rule of `.field input` the `:not()` chain now sits inside `:where(...)`. It weighs
   (0,1,1), so the focus rule (0,2,1) wins. A focused field shows an accent border plus a 2 px
   accent outline and a halo. The same applies to `.f-control` (select, date, time).
2. New theme variable `--control-border`, at least 3:1 on `--bg` and `--surface`, in light and dark.
   It is declared in `packages/ui/src/styles/tokens.css` (#7a7a76 / #7a7a7a),
   `apps/web/src/app/globals.css` (#7a8a99 / #7a8494), `apps/supplenze/src/app/theme.css`
   (#7a6c70 / #857a7d) and `apps/verifica/src/app/theme.css` (#6f7f72 / #738276). Orario inherits
   the tokens. It is used for fields, `.f-box`, the file button, today's ring in the calendar and,
   in `screens.css`, the grade cells (`.cell:hover`, `.cell:placeholder-shown`). `--line-strong`
   stays for dividers. Hover on a field now uses `--muted`, which is darker than the resting
   border.
3. These now get a 2 px `var(--accent)` outline: `.f-option[data-focused]`, the active option of
   the command palette (`.cmdk [role="option"][aria-selected="true"]`),
   `.f-check[data-focus-visible] .f-box` and `.f-cal-day[data-focus-visible]`. The palette input no
   longer removes the outline. `.cell:focus` and `.inline-input:focus` also get a solid outline.
4. `label.btn:has(> input:focus-visible)` shows the outline. This covers `ScanUpload` in
   `collegial-signatures.tsx`, and any upload button built the same way, in every app.
5. `.f-segment` is at least 24×24 px. The literal separators stay narrow.

## A11Y-4: no horizontal scroll at 320 px

1. `.field, .f-field { grid-template-columns: minmax(0, 1fr) }` and
   `.form-row > .field, .form-row > .f-field { flex: 1 1 160px; min-width: 0 }` (in
   `controls.css`).
2. `SelectField` (`packages/ui/src/fields.tsx`): `SelectValue` shows only the option's label
   (`selectedText`), not its hint.
3. The two tables of `/segreteria/orario` are now inside `Scroll`, with a hidden caption. The
   scrutiny tables were already inside one. The real cause of the overflow on `/segreteria/orario`
   was different: an `.sr-only` text (absolute) inside an unpositioned `.wrap` escaped the scroll box
   and widened the page to 370 px. `.wrap` is now `position: relative`, in the web
   (`screens.css`) and in orario (`orario.css`).
4. `.daystrip-week`, `.daystrip-days` and each day (`li` `flex: 0 1 50px`) now shrink.
   `.daystrip-jump` wraps. The toolbars (`.actions`, `.form-row`) already wrapped.
5. An e2e test at 320×640, light and dark, covers the five pages of the card.

## A11Y-12: no information by colour alone

1. New `validityStatusText()` in `apps/web/src/lib/format.ts` writes «A rischio: restano 12 h» or
   «Limite superato: serve una deroga del consiglio». It is shown in the family home (under
   «Assenze» and in «Assenze rispetto al limite») and in `famiglia/[sid]/assenze`. The status and
   the remaining minutes still come from the API, with the school's thresholds.
2. The roll call strip now uses height as well as colour: an absence is a full red bar, a late
   entry or early exit an amber bar half as tall, a day with nothing a low grey tick. A legend sits
   under the table. The hidden text now reads «3 assenze, 2 entrate o uscite fuori orario negli
   ultimi 30 giorni» (`recentAttendanceText()`).
3. «Presente» when pressed shows a tick (`content: "✓" / ""`, hidden from screen readers) and an
   inset green bar. A pressed segmented choice (`.tabs [aria-pressed|aria-current|aria-selected]`)
   gets an inset accent bar, at least 3:1 in both themes. In orario, the pressed tab gets the same
   bar.
4. `TimetableGrid`: today's column header says «(oggi)» and has `aria-current="date"`.
5. The count in the menu (`shell.tsx`) hides the bare number from screen readers and reads «, 3
   cose da fare» or «, 12 classi» (`navCountText()`, new `countOf` field on `NavItem`).

## A11Y-18: print with the dark theme, email language

1. In `globals.css`, a `@media print { :root { … color-scheme: light } }` block after the dark one
   redeclares every light value. A unit test (`apps/web/src/app/theme.test.ts`) keeps it identical
   to the light `:root`. For the tools, the dark blocks in `tokens.css` and in the themes of
   supplenze, verifica and orario (and the three in `verifica.css`) are now
   `@media screen and (prefers-color-scheme: dark)`: on paper they keep the light values.
2. An e2e test prints `/classi/:id/evacuazione` with `colorScheme: 'dark'`. It checks that every
   printed text is at least 4.5:1 against the paper under it.
3. `apps/api/src/worker/smtp.ts` adds a `Content-Language: it` header to every message
   (`MAIL_LANGUAGE`). The new helper `mailHtmlDocument()` wraps a future HTML part in
   `<html lang="it">`.

## Tests

- `apps/web/e2e/style.e2e.ts` (new, 6 tests):
  - focus outline after Tab on the `/accedi` email, a check box, a list option and a calendar day;
  - border contrast;
  - segment size;
  - 320 px on the five pages, light and dark;
  - «A rischio» and «Limite superato» as text (the overview response is changed on the way with
    `page.route`);
  - the strip text and legend;
  - pressed marks, «(oggi)», menu counts;
  - dark printing.
- `apps/web/src/app/theme.test.ts` (new): contrast of `--control-border`, `--accent` and `--green`,
  and the print block equal to the light theme.
- `apps/web/src/lib/format.test.ts`: `validityStatusText`, `recentAttendanceText`, `navCountText`.
- `packages/ui/src/blocks.test.tsx`:
  - `SelectValue` without the hint;
  - `--control-border` at least 3:1 in both themes;
  - the `:where()` rule and the outline rules;
  - dark tokens on screen only.
- `apps/api/src/worker/smtp.test.ts`: `Content-Language: it` in the sent message and in
  `formatMessage`; `mailHtmlDocument` declares `lang="it"`.

## Runs (test database `registro_test_a11y_style` on 5433, ports 3430-3439)

- `apps/web/e2e/style.e2e.ts`: 6 of 6 pass.
- Full web e2e (desktop and phone): 91 pass, 3 fail. On a second run:
  - `admin.e2e.ts:429` (SUB-7) fails on unchanged `main` too. `getByRole('link', { name: 'Supplenze' })`
    also matches «Supplenze di oggi» in the menu, so it needs `exact: true`. It is not part of this group and
    is left to the owner of SUB-7.
  - `teacher.e2e.ts:133` (desiderata) and `phone.e2e.ts:12` pass. They were slow first compiles of
    `next dev`, and the phone test passed 3 times out of 3 after that.
- Tools alone: verifica 2/2, orario `e2e:alone` 2/2, supplenze 2/2.
- `TURBO_FORCE=true pnpm check` passed lint, typecheck, layers, docs, site, docker and publiccode, plus the
  tests of every package except the API. In the API, 170 of 184 files passed. The other 14 are DB e2e
  files whose `beforeAll` timed out at 60 s. The machine was overloaded (load about 160, many worktrees
  in parallel), and the shared Postgres answered «max_locks_per_transaction» (53200). Those 14 files,
  plus `smtp.test.ts`, then passed alone: 15/15, 29 tests. Their code is not touched here.
- The pre-commit hook (`pnpm check`) refused the commit for the same reason. The load had reached about 280,
  and each API DB file took about 1000 s, beyond any hook timeout. Skipping the hook was not
  allowed, so the work is **staged but not committed**. On a quieter machine, run
  `TURBO_FORCE=true pnpm check` and then a plain `git commit`. The prepared message is in the final
  report.

## What is left

- The «Presente» check in `style.e2e.ts` runs only if the demo roll call has a pressed «Presente».
  The rule itself is in `screens.css`.

- I did not check the tools' focus states screen by screen beyond their own e2e (axe). Supplenze
  and verifica have their own `.tabs` styles. Verifica already has an accent border on the
  pressed tab, and supplenze fills it with the accent colour.
- `apps/web/src/app/(app)/oggi/page.tsx` also draws a `.heat` strip (per class, decorative, `aria-hidden`). It now gets
  the new heights too: any event is a full bar.
- The audit's other A11Y cards are not part of this group.
