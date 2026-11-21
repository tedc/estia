# Note per l'integrazione: gruppo «shell» (A11Y-1, A11Y-2, A11Y-16, TOOL-3)

Branch `worktree-wf_171b0cea-daf-1`, da `main` b3bd87ea. Database di test usato:
`registro_test_a11y_shell` (porta 5433). Le schede, `docs/gaps.md`, `docs/devlog.md` e
`memory/current-task.md` restano da aggiornare all'integratore.

## Migrazioni

- `packages/db/drizzle/0290_a11y_16_accessibility.sql` (generata): tabella `accessibility_reports`,
  colonne `schools.accessibility_statement_url` e `schools.accessibility_contact_email`.
- `packages/db/drizzle/0291_a11y_16_accessibility_rls.sql` (scritta): RLS, grant minimi (SELECT,
  INSERT; UPDATE solo della risposta), trigger che rifiuta una seconda risposta, grant delle due
  colonne di `schools`.
- Se un altro ramo ha già preso 0290/0291, vanno rinumerate (file, `packages/db/drizzle/meta/_journal.json`, snapshot):
  sono solo additive e non dipendono da altro.
- Prefisso nuovo `acr` (`accessibilityReport`) in `packages/domain/src/ids.ts` e
  `packages/contracts/src/common.ts`.

## A11Y-1: il menu del telefono fuori dal Tab quando è chiuso

Fatto (lavoro ripreso dal costruttore precedente, rivisto e tenuto).

- `apps/web/src/components/shell.tsx`: sotto 860 px (`useMediaQuery`) il menu chiuso ha `inert`;
  aperto prende il focus sulla prima voce, Tab resta dentro, Esc e il velo lo chiudono e riportano
  il focus su «Apri il menu»; mentre è aperto barra, contenuto e barra delle schede delle famiglie
  sono `inert`. Il cambio di pagina lo chiude e il focus va all'h1 nuovo (A11Y-2). La barra in alto
  è un `<header>`, il menu `aria-label="Menu del registro"`.
- `apps/web/src/app/globals.css`: `visibility: hidden` dopo la transizione, `scroll-padding-top` e
  `-bottom` di 64 px sotto 860 px. Sopra 860 px nulla cambia.
- Test: `apps/web/e2e/phone.e2e.ts` (390 px: Tab dal caricamento al contenuto, focus nel menu, 40
  Tab che restano dentro, Esc, velo, cambio di pagina, `expectAccessible`),
  `apps/web/e2e/shell.e2e.ts` (sul computer il menu resta nel Tab).

## A11Y-2: un titolo per ogni pagina, h1 in ogni stato, 404 in italiano

Fatto.

- `packages/ui/src/blocks.tsx`: `documentTitle`, `TitleFromHeading` (tiene `document.title` uguale
  all'h1: «‹h1› · ‹classe o studente› | Estia», con `data-title` e `data-title-context`),
  `PageHead` con `docTitle`, `ErrorNote` con `status` (niente «Riprova» per 401, 403, 404),
  `PageState` (h1 in caricamento, errore, vuoto, senza permesso). In `packages/ui`, quindi
  disponibili anche agli strumenti (che oggi non li montano: vedi «Resta»).
- `apps/web/src/app/layout.tsx`: modello del titolo e `TitleFromHeading` (due righe; l'altro ramo
  di sicurezza tocca lo stesso file: unione semplice).
- La cornice mostra un h1 di riserva (`data-fallback`, nome della voce del menu da
  `apps/web/src/components/page-name.ts`) finché la pagina non ha il suo; il CSS lo nasconde dopo.
- Dopo il cambio di pagina il focus va all'h1 della pagina (o a `#contenuto` finché non arriva);
  un campo che la pagina mette a fuoco da sola lo tiene.
- «Riprova» non compare per un 403: `useLoad` dà `status`; `ErrorNote`/`PageState` della web
  riconoscono anche i messaggi di un 403/404 quando la pagina passa solo il testo.
- Pagine nuove: `apps/web/src/app/not-found.tsx`, `error.tsx`, `global-error.tsx`,
  `apps/web/src/app/(app)/not-found.tsx`, `apps/web/src/app/(app)/error.tsx`, testi in
  `apps/web/src/components/page-problems.tsx`. H1 negli stati di `session.tsx`, `page.tsx`, dei
  layout di classe e famiglia («Classe non trovata», «Studente non trovato»).
- Test: `packages/ui/src/blocks.test.tsx`, `apps/web/src/components/page-name.test.ts`,
  `apps/web/e2e/shell.e2e.ts` (titolo che cambia su tre pagine, focus sull'h1, 403 senza
  «Riprova» con un h1, 404 in italiano con `expectAccessible`).

## A11Y-16: dichiarazione di accessibilità e segnalazioni

Fatto.

- Dominio: `packages/domain/src/accessibility.ts` (30 giorni, procedura AgID, controllo
  dell'indirizzo su `form.agid.gov.it`, della segnalazione e dei giorni che restano) con test.
- Parametri: gruppo `ACCESSIBILITY` in `apps/api/src/school-settings/criteria.ts` (in fondo al file);
  le rotte `GET`/`POST school/accessibility-settings` stanno nel modulo nuovo `apps/api/src/accessibility/`,
  non nel controller condiviso. Scrive la presidenza.
- API: `GET accessibility` (tutti), pubbliche `GET public/schools/:code/accessibility` e
  `POST …/accessibility/reports`, presidenza `GET accessibility-reports`,
  `POST accessibility-reports/:id/answer`. Segnalazione e risposta in `audit_log`.
  Registrazione in `apps/api/src/app.module.ts` (tre righe).
- Web: piede comune `apps/web/src/components/accessibility-footer.tsx` in fondo al menu
  (`shell.tsx`), su `/accedi` (nuovo `apps/web/src/app/accedi/layout.tsx`: `apps/web/src/app/accedi/page.tsx` NON è
  toccata, per l'unione con il ramo di sicurezza) e su ogni `/scuole/[codice]/*` (nuovo
  `layout.tsx`). Pagine nuove `/accessibilita`, `/scuole/[codice]/accessibilita` (modulo),
  `/segreteria/accessibilita` (presidenza: impostazioni con l'avviso finché manca la dichiarazione,
  segnalazioni con i giorni rimasti e «Rispondi»). Voce di menu «Accessibilità» per la presidenza e
  avviso in fondo al menu finché manca la dichiarazione. `apps/web/src/app/(app)/segreteria/parametri/page.tsx` NON è toccata.
- Documento: `docs/compliance/agid-accessibilita.md` riscritto (test, sezione «Informazioni per la
  dichiarazione», scadenze); `docs/api.md`; voce in `docs/decisions.md`.
- Test: `packages/domain/src/accessibility.test.ts`, `packages/db/src/accessibility-reports.test.ts`
  (RLS, niente DELETE né riscrittura, risposta una volta), `apps/api/src/accessibility/a11y-16.e2e.test.ts`,
  `apps/web/e2e/accessibility.e2e.ts` (i tre collegamenti su `/accedi`, `/scuole/:codice/albo` e
  `/oggi`; la presidenza imposta, un visitatore segnala, la presidenza risponde).

## TOOL-3: la pagina «Strumenti» del registro

Fatto.

- Dominio: `packages/domain/src/tool-catalogue.ts` (`toolKindOf` dai permessi, `toolHomeOf`
  dall'indirizzo di ritorno) con test.
- API: modulo nuovo `apps/api/src/tools/` con `GET tools` (strumenti del repository, registrati o no,
  e quelli aggiunti dalla scuola; scopo, link, permessi, `mayConnect`, accessi attivi della persona).
  Contratto `packages/contracts/src/tools.ts`.
- Web: `apps/web/src/components/tools-list.tsx` (`ToolsBlock`, `toolState`) in
  `apps/web/src/app/(app)/strumenti/page.tsx` («Strumenti»: elenco, poi le proposte da confermare
  per i docenti). La voce del menu si chiama «Strumenti» e c'è anche per l'ufficio non docente.
  `GrantsBlock` resta nei Parametri (la presidenza vede gli accessi di tutti).
- Test: `packages/domain/src/tool-catalogue.test.ts`, `apps/web/src/components/tools-list.test.ts`,
  `apps/api/src/tools/tool-3.e2e.test.ts`, `apps/web/e2e/tools.e2e.ts`, un controllo in più in
  `apps/web/e2e/admin.e2e.ts` (lo strumento registrato con il suo «Apri»).

## Resta

- A11Y-16: la risposta alla segnalazione non parte per email dal registro (la presidenza la manda
  a mano all'indirizzo indicato); nessun promemoria quando mancano pochi giorni.
- A11Y-2: gli strumenti (`apps/verifica`, `apps/supplenze`, `apps/orario`) non montano ancora
  `TitleFromHeading` né i collegamenti di accessibilità; le altre pagine della web che mostrano
  solo un `ErrorNote` sotto il proprio `PageHead` vanno bene, ma non tutte usano `status` di
  `useLoad` (il riconoscimento del messaggio copre il caso).
- TOOL-3: i link «Apri» degli strumenti non registrati non esistono (la scuola non ha ancora un
  indirizzo); `/segreteria/orario/generatore` con lo strumento resta rinviato.
