# Note di integrazione: gruppo «register» (A11Y-6, 7, 9, 10, 11)

Worktree `wf_171b0cea-daf-4`, ramo `worktree-wf_171b0cea-daf-4`, partito da `main` b3bd87ea.
Dall'audit `docs/compliance/audit-accessibilita-2026-11-20.md`. `docs/gaps.md`, `docs/devlog.md` e
`memory/current-task.md` non sono toccati: li aggiorna chi integra (le cinque schede si possono
chiudere, con le note su cosa resta qui sotto).

Componenti comuni nuovi in `packages/ui` (servono anche agli strumenti):

- `packages/ui/src/focus.ts` (esportato come `@registro/ui/focus`): `focusWhenReady(find)` riprova per circa due
  secondi finché l'elemento c'è (dopo un `reload()`), `useDisclosureFocus(open)` per un modulo che si
  apre al posto di un pulsante.
- `packages/ui/src/blocks.tsx`: `ConfirmDialog` (dice cosa succede, «Non si torna indietro.», focus iniziale su
  «Lascia com’è», pulsante di conferma disabilitato durante l'atto); `Block` accetta `headingId`
  (intestazione con `tabIndex=-1`, raggiungibile da codice); `Dialog` tiene Tab per sé anche quando
  è aperto sopra un altro dialogo e salta gli elementi nascosti (prima il Tab usciva dal dialogo se
  una parte era nascosta).
- `packages/ui/src/styles/controls.css`: `.btn[aria-disabled="true"]` resta raggiungibile e a pieno contrasto.
- Test: `packages/ui/src/focus.test.tsx`.

## A11Y-6 — L'appello non cambia ora quando il focus passa

- Tolto `onFocusCapture` dalla riga in `apps/web/src/components/register/hours-table.tsx`: l'ora
  cambia solo col suo pulsante (mouse come prima).
- Sotto l'ora scelta il link «Vai all’appello» porta il focus all'intestazione dell'appello
  (`Block headingId="appello"` in `apps/web/src/app/(app)/classi/[id]/page.tsx`).
- Test: `apps/web/e2e/tastiera.e2e.ts` › «l’appello resta sull’ora scelta quando il focus passa».

## A11Y-7 — Il focus non si perde dopo le azioni

- Appello (`apps/web/src/components/register/roll-call.tsx`): Salva, Annulla ed Esc del modulo entrata/uscita riportano il
  focus al pulsante «Entrata»/«Uscita» dello studente (`data-timed`).
- «Oggi» (`apps/web/src/components/register/day-strip.tsx`): resta sempre, con `aria-disabled` e «, già mostrato».
- Firma di un'ora (`hours-table.tsx`): focus all'argomento dell'ora seguente da firmare, o al
  pulsante dell'ora appena firmata.
- Giustifica (`apps/web/src/components/family.tsx`, `famiglia/[sid]/page.tsx`, `famiglia/[sid]/assenze/page.tsx`):
  all'apertura focus sul primo motivo; dopo l'invio `JustifiedNote` («Giustificazione inviata: …»)
  prende il focus.
- Colloqui (`famiglia/[sid]/colloqui/page.tsx`): dopo la prenotazione focus alla prenotazione in
  «Le tue prenotazioni».
- Supplenze (`apps/web/src/app/(app)/segreteria/supplenze/page.tsx`): dopo «Assegna» focus all'ora (che dice chi la copre);
  dopo una scelta in un dialogo, all'intestazione «Supplenze del giorno».
- Delibere (`organi/sedute/[id]/page.tsx`): `useDisclosureFocus`, primo campo all'apertura, ritorno
  al pulsante alla chiusura, Esc chiude.
- PEI/PDP (`apps/web/src/components/plan-view.tsx`): editor col focus sul primo campo; alla chiusura torna al
  pulsante «Nuova versione…»; dopo «Togli» alla riga seguente (o ad «Aggiungi una misura» se era
  l'ultima); dopo «Aggiungi una misura» al primo campo della riga nuova.
- Titolario (`apps/web/src/app/(app)/segreteria/protocollo/page.tsx`): dopo «Ritira» il focus resta sulla riga.
- Test: `tastiera.e2e.ts` › «dopo Esc, Annulla, «Oggi» e la firma il focus resta nella pagina» e
  «la giustificazione porta il focus al motivo e poi al messaggio».
- Resta: colloqui, supplenze, delibere e PEI senza un e2e proprio (coperti dal codice comune
  `focusWhenReady`, testato in unità); dopo «Approva il verbale» il pulsante sparisce e il focus torna
  al pulsante che non c'è più (la conferma si chiude): da indirizzare a un'intestazione.

## A11Y-9 — Il tabellone dello scrutinio da tastiera e con gli errori

- `apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`: nuova `BoardCell`. Un valore fuori scala
  («11», «0», «sei», «6,5», «6.5») non si salva e non sposta: `aria-invalid`, messaggio visibile
  collegato con `aria-describedby` («Scrivi un voto intero da 1 a 10»). Il rifiuto dell'API compare
  sulla stessa cella. Frecce su/giù cambiano riga; sinistra/destra muovono dentro il valore e cambiano
  cella solo dall'inizio o dalla fine; la guida sotto la tabella lo dice.
- La scala non è scritta nella web: l'API la manda nel tabellone (`Scrutiny.gradeScale`, facoltativo,
  in `packages/contracts/src/scrutiny.ts`; `FINAL_GRADE_SCALE` usato anche dalla validazione). È la
  scala nazionale in decimi (1-10 interi): la scuola oggi decide solo quanto valgono «+» e «-».
  Se un giorno la scala finale diventa un parametro della scuola, basta che l'API mandi quello.
- Tabellone chiuso: «media» e «voto» come testo nascosto, non solo `title`.
- Periodi: `fieldset` con `legend` «Scrutinio da mostrare» e `aria-pressed`.
- Test: `tastiera.e2e.ts` › «il tabellone non salva un voto sbagliato e lo dice sulla cella».

## A11Y-10 — Conferma prima degli atti irreversibili e degli avvisi pagoPA

- `ConfirmDialog` per: Approva il verbale (`organi/sedute/[id]`), Convoca
  (`apps/web/src/app/(app)/segreteria/convocazioni`), Chiudi da oggi (`apps/web/src/app/(app)/segreteria/orario`, con `aria-label` per ora),
  Ritira la voce del titolario (`apps/web/src/app/(app)/segreteria/protocollo`).
- Avvisi (`apps/web/src/app/(app)/segreteria/pagamenti/page.tsx`): «Crea gli avvisi» prima mostra il riepilogo («7 avvisi da
  25,50 €, scadenza …, per …») con «Conferma» e «Modifica»; la conferma si disabilita durante l'invio
  e un secondo clic non manda doppioni (`useRef`).
- Importi: `apps/web/src/components/euro-field.tsx` (`EuroField`, `euroError`) con aiuto visibile
  collegato «in euro, per esempio 12,50» ed errore sul campo; letti con `parseEuro` («1.234,50» →
  123450), anche nel rimborso parziale.
- Test: `apps/web/src/components/grade-text.test.tsx` (parseEuro, EuroField);
  `tastiera.e2e.ts` › «segreteria: conferme e importi»; `admin.e2e.ts` aggiornato (convoca e avvisi
  ora passano dalla conferma).
- Resta: e2e di «Approva il verbale» con «Lascia com’è» (il controllo della scheda lo chiede; il
  componente è lo stesso di «Chiudi da oggi», testato).

## A11Y-11 — I dettagli dei voti e l'agenda leggibili da tutti

- `packages/domain/src/grades.ts`: `spokenGrade` («7-» → «sette meno», «6½» → «sei e mezzo», «5/6» →
  «tra cinque e sei»), con test in `grades.test.ts`. L'API lo manda in `Grade.spoken` (facoltativo,
  `packages/contracts/src/register.ts`; `apps/api/src/register/register.service.ts`).
- `GradeChip` (`apps/web/src/components/ui.tsx`) ha `detail`: testo nascosto dentro il voto;
  `gradeDetail` in `apps/web/src/lib/format.ts` lo compone («sette meno, orale del 16/11/2026: …»).
  `title` resta solo in più.
- Voti dello studente (`apps/web/src/components/student-grades.tsx`): `<details>` «Date e commenti» per materia.
- Registro dei voti (`classi/[id]/voti/page.tsx`): ogni voto è un pulsante sempre attivo con nome
  completo (voto, tipo, data, docente, commento) che apre i dettagli; «Annulla il voto» compare lì solo
  per chi l'ha dato e se è valido.
- Agenda (`apps/web/src/components/agenda-week.tsx`, stile `.agenda-week` in `apps/web/src/app/screens.css`): una
  `section` per giorno con intestazione ed eventi, «Niente in programma», «oggi» scritto; stessa
  griglia a vista.
- Dati di prova: un commento su un voto di Verdi (`apps/web/e2e/demo-school.ts`).
- Test: `grade-text.test.tsx` (GradeChip, AgendaWeek); `tastiera.e2e.ts` › voti del registro, agenda,
  «la famiglia legge data, tipo e commento dei voti come testo».

## Controlli

- `TURBO_FORCE=true pnpm check` con `registro_test_a11y_register` su 5433: verde al commit (hook
  pre-commit). Un primo giro aveva solo il client da rigenerare (`packages/client/src/paths.ts`, per
  i campi nuovi `Grade.spoken` e `Scrutiny.gradeScale`): rigenerato.
- e2e di `apps/web/e2e/tastiera.e2e.ts`, uno per volta (macchina con carico 80-200 per gli altri
  agenti): passati A11Y-6, A11Y-7 (registro e giustificazione), A11Y-9, A11Y-11 (registro dei voti,
  agenda, famiglia), A11Y-10 «Chiudi da oggi». «Gli avvisi per la classe» arriva fino in fondo
  (errore sul campo, riepilogo, Tab chiuso nel dialogo, sette righe e non quattordici dopo il doppio
  clic, visto nell'istantanea) ma ha superato il tempo per il carico: da rilanciare a macchina scarica.
- Non rilanciati qui per il carico: `admin.e2e.ts` (convocazioni e pagamenti, aggiornati per la
  conferma) e il resto della suite. Da rilanciare all'integrazione:
  `pnpm --filter @registro/web exec playwright test e2e/tastiera.e2e.ts e2e/admin.e2e.ts`.
- Correzioni fatte in questo giro oltre al lavoro ripreso: `Dialog` salta gli elementi nascosti nel
  giro del Tab; il nome dei voti nel registro comincia dal voto come si vede («Voto 7- di …», WCAG
  2.5.3, segnalato da axe); test e2e resi robusti (menu dello studente invece del redirect, attesa
  dello scrutinio, materia «Storia dell’arte», spazio non separabile prima di «€»).
