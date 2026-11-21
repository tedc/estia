# Integration notes: accessibility, group «components» (A11Y-5, A11Y-8, A11Y-13, A11Y-14)

Branch `worktree-wf_171b0cea-daf-3`, from `main` at `b3bd87ea`. Test database used:
`registro_test_a11y_components` on port 5433 (created with owner `registro`, `CONNECT` for
`registro_app` and `registro_auth`, migrated with `db:migrate`). Ports used: 3440-3449.

The shared components moved to `packages/ui` by TOOL-0: the fixes to `Dialog`, `Scroll`, `Block`,
the form controls and the toast live there, so `apps/verifica`, `apps/supplenze` and
`apps/orario` get them too. The web keeps its re-export files (`fields.tsx`, `toast.tsx`).

## A11Y-5: focus enters and stays in dialogs and in the command palette

- `packages/ui/src/blocks.tsx`: `Dialog` uses React Aria's `FocusScope contain` (new dependency
  `react-aria` 3.53.1 in `packages/ui`, same release line as `react-aria-components` 1.22.1).
  `FirstField` puts focus on the first *reachable* field (no hidden inputs of React Aria's date or
  choice, no `tabindex=-1`, disabled, `aria-hidden` or zero-size elements), past the «Chiudi» of
  the head, so a date first field gets focus on its first segment. Focus returns to the opener
  with `restoreFocus` of the scope (a manual `previous.focus()` was pulled back in by `contain`).
  `isReachable()` exported. The hand-made Tab loop on the scrim is gone.
- `apps/web/src/components/palette.tsx`: `FocusScope contain` around the palette; the count of
  results or «Nessun comando per …» is a `role=status` outside the `listbox`, which is hidden
  when empty; `aria-expanded` follows the results. Focus already went back to the opener.
- `apps/web/src/app/screens.css`: the selected option has a bar and bold, not only a tint.
- Behaviour of the dialogs that worked (/segreteria/persone) unchanged: first field focused.
- Not done: the background is not `inert` (FocusScope already brings focus back); `Modal` of
  React Aria not adopted, to keep the scrim and the markup of every dialog as they are.

## A11Y-8: errors on the field, messages that stay, required fields marked

- `packages/ui/src/toast.tsx`: two regions always on the page (`role=status` for what went well,
  `role=alert` for errors), never nested; errors stay until «Chiudi il messaggio» or Esc; what
  went well waits while pointer or focus is on it. `run(action, done, { what, explain, onError })`:
  `what` opens the error («Voto di Verdi Giulia, orale del 12/11/2026: …»), `explain` replaces a
  generic API message, `onError` marks the field. `ToastArea` exported for the markup test.
- `packages/ui/src/fields.tsx`: `error=` on `SelectField`, `DateField`, `TimeField`, `Checkbox`
  (`aria-invalid` + message linked); `RequiredMark` «(obbligatorio)» next to the label of a
  required control; `useFieldErrors()` + `fieldOfError()` for native `.field` inputs: marks the
  field an API error concerns (by stable code or by the path of `validation_failed`), links the
  message, puts focus back on it.
- `packages/ui/src/styles/controls.css`: native `.field` labels whose control is `required` show
  «(obbligatorio)» (alternative text empty: the control already says it); invalid native fields
  and grade cells get the red border.
- `apps/api/src/common/api-exception.filter.ts`: `already_exists` says what to change
  (stable code unchanged).
- Grade book (`classi/[id]/voti`) and roll call (`apps/web/src/components/register/roll-call.tsx`): the message names the
  student and the column; the refused cell has `aria-invalid` and a linked description; focus stays.
- New class (`apps/web/src/app/(app)/segreteria/classi/page.tsx`): «Esiste già una classe 5ª A in questo anno: scegli un’altra
  sezione.», on the section field. People (`apps/web/src/app/(app)/segreteria/persone/page.tsx`): tax code and password errors on
  their field.
- Not done: other forms of the segreteria still show API errors only in the toast (now persistent);
  they can adopt `useFieldErrors()` one by one.

## A11Y-13: accessible names and consistent labels

- Names start with the visible text, the context in `sr-only` text after it: slots of
  `famiglia/[sid]/colloqui`, «Leggi», «Ho preso visione», «Scarica PDF» of `pagelle`, «Scarica (n kB)»
  of the public albo (`admin.e2e.ts` updated), signers of `plan-view.tsx`, repeated buttons of
  `supplenze`, `orario`, `convocazioni`, `mof`, the timetable generator.
- PEI measures numbered in the names («Misura 2: tipo», «Togli la misura 2»).
- Lock of the generator: fixed name «Blocca …» with `aria-pressed`; plan versions and scrutiny
  periods: `aria-pressed` inside a `fieldset` with a hidden `legend`.
- Timetable cells of `classi/[id]/orario` say «, togli dall’orario da oggi».
- «Media dell’anno» becomes «Media del ‹periodo›» when a period is chosen.
- Family entries defined once (`apps/web/src/lib/family-nav.ts`): same names in menu, tab bar
  and h1 («Andamento», «Agenda», «Comunicazioni»); `aria-current` by prefix in the tab bar too.
- `Scroll` (`packages/ui`) is a `region` named by `label` or by the caption of its table; the
  lists that scroll in `importa` («Righe con errori») and `circolari` («Chi manca») use it.

## A11Y-14: status messages announced, MAD form

- `Block liveHint` puts the hint in a `role=status`: protocol, albo, payments («x di y documenti»).
- Import preview: one-sentence summary in a `role=status`, «Mancano le colonne» in `role=alert`.
- Cover criteria: «Stesso plesso spostato al 3° posto» in a `role=status`, focus follows the
  moved criterion; substitution types say their new place in the toast.
- Public MAD form: birth date is a text field with `autocomplete="bday"` (parsed by
  `apps/web/src/lib/date-input.ts`, with a linked hint and error); the send button stays active and
  the unticked box says what is missing next to it, focus on it; the example of posts is linked
  with `aria-describedby`.

## Tests

- `packages/ui/src/a11y.test.tsx`: required mark, error on the field, `fieldOfError`, toast regions,
  `Scroll` region, `Block liveHint`.
- `apps/web/src/lib/date-input.test.ts`, `apps/web/src/lib/family-nav.test.ts`.
- `apps/api/src/common/api-exception.filter.test.ts`: the conflict message says what to change.
- `apps/web/e2e/a11y-components.e2e.ts`: focus in the daily register dialog (20 Tab, 12 Maiusc+Tab)
  and back on the opener; people dialog unchanged; tax code error on the field; existing class;
  protocol count in a status; MAD form (`bday`, linked example, errors next to the boxes); grade
  out of scale marks the cell and the message is still there after 10 s; command palette focus,
  status and restore; names start with the visible text on colloqui, pagelle and public albo
  (`label-content-name-mismatch` with `wcag22aa`).

## Runs and what is left

- `TURBO_FORCE=true pnpm check` with this worktree's database: lint, typecheck, layers, docs,
  site, Dockerfile and publiccode checks green; unit tests green in every package except
  `@registro/api`, whose DB suites timed out (`Timeout starting forks runner`, closed pools)
  while the machine was at load 100-250 with the other worktrees. The pre-commit `pnpm check`
  was green, partly from turbo's cache. **Rerun `TURBO_FORCE=true pnpm check` on a quiet machine
  before merging.** The only API change is the message of `already_exists` and its unit test.
- Web e2e (`apps/web`, desktop, API 3441, web 3440): `a11y-components.e2e.ts` 9/9 green. On the
  full suite 89 passed and 8 failed. Two of those were real and are fixed: the albo download name
  (`admin.e2e.ts`, there is a space before «:» after the visually hidden text) and «Supplenze»,
  which also matched «Supplenze di oggi», a link already on main (`exact: true`). The other six
  (both `a11y.e2e.ts` tests, `parametri` ×2, `statistiche…`, `generatore dell’orario…`) failed
  with timeouts, `ERR_NETWORK_IO_SUSPENDED`, or a form submitted before hydration under that
  load. They were not rerun green: rerun them.
- Not run: the tools' own e2e (`apps/verifica`, `apps/supplenze`, `apps/orario`); their unit
  tests are green. They use `Dialog`, `Scroll` and the toast of `packages/ui`, so run them.
- Open points: no `inert` background (FocusScope is enough for Tab); other segreteria forms can
  adopt `useFieldErrors()`; hidden context text after a visible label adds a space to the name
  («Scarica (1 kB) : atto …»). Voice control still matches, because the name starts with the
  visible words.
- Caution for the integrator: an earlier e2e run of this worktree, through a shared scratch env
  file that another agent had overwritten, created one invented demo school in the test database
  `registro_test_a11y_register`. That is test data only, but that agent's database has an extra school.

## Review (adversarial, 21/11)

Every «Fatto quando» point of A11Y-5, A11Y-8, A11Y-13 and A11Y-14 was read against the code
and the e2e. The golden rules are untouched. No table, no migration, no act is deleted or
overwritten. The one API change is the text of `already_exists`, and its stable code stays.
The logic stays in the API (the web only maps an error code to a field).

Fixed on this branch:

- **Toast stuck after closing from the keyboard** (`packages/ui/src/toast.tsx`). «Chiudi il
  messaggio» is removed while it has focus, so no `blur` arrives. The «held» flag stayed on,
  and the next message that went well never went away. On top of that, focus fell to the top
  of the page. Now hover and focus are tracked apart, and an empty area holds nothing. Focus
  goes back to where it came from (the grade cell, say) when the message goes (WCAG 2.4.3).
- **A refused grade was sent again on blur** (`classi/[id]/voti`). Leaving the cell to reach
  «Chiudi il messaggio» sent the same refused value again and brought the error back. Now a
  cell marked `aria-invalid` is not sent on blur until the teacher changes it. Enter still
  sends it on purpose.
- e2e `a11y-components.e2e.ts`: the grade test now closes the message from the keyboard. It
  checks that focus goes back to the cell, that no new alert appears, and that the next
  success message goes away by itself. Without the toast fix this test fails (checked, both
  ways). A new test opens the people dialog in its error state at 320 px in the dark theme:
  no sideways scroll, the close button on screen, axe clean.

Verified by running, not only read:

- `a11y-components.e2e.ts` 10/10 passed. Full web e2e: 94 passed and 4 failed in one run.
  Rerun alone: `office.e2e.ts` import and `register.e2e.ts` passed, and both `a11y.e2e.ts`
  tests passed (56.9 s and 9.4 s, close to the 60 s limit under a load of about 80). The
  failures were timeouts while `next dev` compiled under load (one page was stuck on «Apro il
  registro…»), not assertions.
- Tools that share `packages/ui`: verifica 2/2, supplenze alone 2/2, supplenze connected 1/1,
  orario connected 2/2, orario alone 2/2.

Still open (not blockers, for the cards that follow):

- The dialog background is not `inert`, and `Modal` of React Aria is not used. FocusScope
  keeps Tab inside, but a screen reader's virtual cursor can still read the page behind.
  The card lists `inert` as «meglio», not as required.
- Other segreteria forms still show API errors only in the toast (it now stays until closed).
- Hidden context text adds a space in Chrome («Scarica (1 kB) : atto …»). It is cosmetic,
  because the name still starts with the visible words.
- A new message that arrives while the pointer is already on the toast area is not held
  until the pointer moves.
