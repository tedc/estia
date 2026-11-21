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

## Review

Revisione avversaria del gruppo «register», sullo stesso ramo, dopo 291d569b. Riletti i «Fatto
quando» delle cinque schede contro il codice, le regole d'oro di `AGENTS.md`, i test e i
componenti comuni in `packages/ui` usati anche dagli strumenti.

Regole d'oro: nessuna migrazione e nessuna tabella nuova sul ramo (290 migrazioni, come `main`);
nessun atto cancellato o riscritto (le conferme stanno davanti agli stessi endpoint di prima);
le API cambiano solo in aggiunta (`Grade.spoken`, `Scrutiny.gradeScale`, facoltativi); la
logica nuova sta in `packages/domain` (`spokenGrade`) e nell'API (la scala del tabellone), la web
la legge. Nessun cambiamento ad autorizzazioni o tenant.

Corretto in questa revisione:

- `ConfirmDialog` (`packages/ui/src/blocks.tsx`): il pulsante di conferma era `disabled` durante
  l'atto, quindi il focus cadeva sul `body` proprio mentre l'atto partiva (A11Y-7) e restava lì
  se l'API rifiutava. Ora è solo `aria-disabled` e un `useRef` ignora la seconda pressione anche
  prima del nuovo render. Test in `packages/ui/src/focus.test.tsx` (mai `disabled`).
- Avvisi pagoPA (`apps/web/src/app/(app)/segreteria/pagamenti/page.tsx`): stesso difetto su
  «Conferma» e «Modifica»; ora `aria-disabled`, e «Modifica» non torna al modulo mentre gli avvisi
  partono.
- «Approva il verbale» (`apps/web/src/app/(app)/organi/sedute/[id]/page.tsx`): dopo l'approvazione
  il pulsante spariva e il focus cadeva sul `body` (era nelle cose rimaste aperte). Ora il focus va
  alla nota «Verbale approvato il …» (`#verbale-approvato`, `tabIndex=-1`).
- Tabellone (`apps/web/src/app/(app)/classi/[id]/scrutinio/page.tsx`): l'errore della cella è
  `role="alert"`. Con Invio il focus resta sulla cella e un lettore di schermo non rilegge la
  descrizione da solo: prima l'errore restava muto.
- Dettagli del voto (`.grade-facts` in `apps/web/src/app/screens.css`): la colonna delle
  etichette a 140 px fissi spingeva fuori il valore a 320 px; ora si restringe.
- Tabellone a 320 px: i testi nascosti nuovi («media », «voto », `.sr-only`, posizione assoluta)
  uscivano dalla cornice che scorre e allargavano la pagina a 484 px (WCAG 1.4.10). Ora `.wrap`
  (`Scroll`) in `apps/web/src/app/screens.css` ha `position: relative` e li tiene dentro. Vale
  per ogni tabella larga della web. L'e2e A11Y-9 ora controlla anche la pagina a 320 px.
- e2e nuovo in `apps/web/e2e/tastiera.e2e.ts`, «Approva il verbale» chiede conferma: era il
  controllo della scheda A11Y-10 che mancava. Apre la conferma da tastiera con il focus su
  «Lascia com’è», verifica con l'API che non cambia niente, poi approva e trova il focus sulla
  nota. La presidenza sceglie il verbale su carta per la prova e alla fine rimette la scelta della
  scuola.

Verificato e lasciato com'era:

- A11Y-6, 7, 9, 10, 11: ogni punto dei «Fatto quando» ha il codice e, dove la scheda lo chiede, un
  e2e che fallirebbe senza la correzione.
- Il conteggio del riepilogo degli avvisi corrisponde a quello che crea l'API: iscritti alla data
  per la classe, partecipanti non ritirati per l'uscita.
- Una prova in più, non salvata nel ramo: a 320 px, in tema chiaro e scuro, axe senza errori su
  registro, tabellone con l'errore sulla cella, dettagli del voto (il dialogo sta nei 320 px),
  agenda e andamento della famiglia.
- e2e girati qui (web su 3450, API su 3451, `registro_test_a11y_register`): `tastiera.e2e.ts`
  10 su 10, `phone.e2e.ts` e `meeting-connections.e2e.ts` 6 su 6.

Resta aperto o non verificato:

- A11Y-9 punto 1 dice «la scala viene dai parametri della scuola». Oggi la scala la manda l'API
  (`FINAL_GRADE_SCALE`, da 1 a 10 interi): la web non la scrive, ma la scuola non la sceglie.
  I voti finali in decimi li fissa la norma; se il collegio vuole restringerli (per esempio da 3
  a 10), serve un gruppo in `apps/api/src/school-settings/criteria.ts`. È una decisione per l'umano.
- A 320 px la pagina del registro scorre di lato per `.daystrip-week` (sei giorni da 50 px). Non
  viene da questo ramo ed è già nella scheda A11Y-4.
- Colloqui, supplenze, delibere e PEI: lo spostamento del focus non ha un e2e proprio.
- `admin.e2e.ts`, girato tutto (52 prove): 49 passate. «supplenze: … firmato sul foglio (SUB-7)»
  fallisce per un problema che c'è già su `main`: `getByRole('link', { name: 'Supplenze' })` trova
  anche «Supplenze di oggi» del menu (`apps/web/src/components/shell.tsx`, che questo ramo non
  tocca). Serve `exact: true`. «organi: …» e «calendario e parametri: …» erano scaduti per il
  carico e sono passati al secondo giro.
- Avviso di Next 16.4.2 all'avvio di `next dev` (vulnerabilità nota, consiglia l'aggiornamento):
  come da compito non è aggiornato, da decidere all'integrazione.
