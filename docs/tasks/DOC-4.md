# DOC-4 — Consegne con scadenza e cruscotto della segreteria didattica

- Priorità: P0
- Area: Documenti › Consegna
- Livello: difficile
- Chi: —
- File: scadenze e promemoria dei piani in `apps/api/src/student-plans/plan-deadlines.ts` e
  `apps/api/src/worker/plan-reminders.ts`, `apps/api/src/common/notify.ts` (`notify`, `remind`, `dropReminders`),
  `NOTIFICATION_KINDS` in `packages/domain/src/vocabulary.ts`, il cruscotto «Oggi» della segreteria in
  `apps/api/src/office/office.service.ts`, le pagine in `apps/web/src/app/(app)/segreteria`; promemoria e avvisi
  sono in DOC-26
- Esempio: i promemoria mai ripetuti dei piani (PLAN-6) e l'elenco delle scadenze con filtro per plesso (FUP-19)
- Controllo: e2e dell'API (campagna, consegna, ritardo, campagna annullata con motivo) e della webapp con
  `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: i documenti vanno alla segreteria didattica dentro il registro, non per email.
Oggi la segreteria raccoglie i file a mano e non sa chi manca: c'è solo l'elenco per classe.

Fatto quando:

1. **Campagna di consegna** (tabella nuova con RLS): un modello × chi deve consegnare (tutte le cattedre di certe
   classi, i coordinatori, i referenti dei progetti, persone scelte) × una scadenza. La crea la segreteria o la
   presidenza; si chiude o si annulla con motivo, non si cancella.
2. **Consegnare**: il docente preme «Consegna» e il documento arriva all'ufficio scelto dal modello. Niente email.
3. **Cruscotto «chi ha consegnato»** per la segreteria didattica: per campagna, chi ha consegnato, chi è in
   ritardo, chi ha un documento restituito; filtro per plesso, ordine di scuola, classe; esportazione CSV.
   Una riga «documenti in attesa» nel cruscotto «Oggi» dell'ufficio.
4. **Promemoria e avvisi**: non qui, in DOC-26 (dopo questa scheda).
5. **Scadenze della scuola**: le date iniziali (per esempio piano di lavoro a fine ottobre, programma svolto a
   giugno) sono valori proposti dal modello; la scuola le cambia per ogni campagna.
6. **Carta**: la consegna su carta si registra qui (DOC-6), e conta come consegna nel cruscotto.

## Fatto (21/11/2026)

1. **Campagna**: `delivery_campaigns` (`dlc`, migrazioni 0302-0303 da rinumerare) con un modello, chi consegna
   (`audience`: `teaching_teachers` con le classi scelte, vuoto = tutte quelle del modello, e se si vuole solo
   alcuni docenti; `class_coordinators`; `people`; `project_referents` risponde `scope_not_available` fino a
   DOC-12), una scadenza e l'anno. La crea l'amministrazione (`register.admin`: segreteria e presidenza);
   cambia solo la scadenza mentre è aperta; si chiude o si annulla con motivo, poi non cambia più (trigger
   `registro_guard_delivery_campaign`); niente DELETE. Regole pure in `packages/domain/src/delivery-campaigns.ts`.
2. **Consegnare**: è il «Consegna» del documento (`POST /documents/:id/submit`), che arriva ai destinatari del
   modello dentro il registro. Il docente vede in `/documenti` il blocco «Da consegnare alla segreteria»
   (`GET /delivery-campaigns/mine`) con «Compila» (bozza dai dati del registro) o «Apri».
3. **Cruscotto**: `GET /delivery-campaigns/:id` con una riga per documento atteso e lo stato (da consegnare,
   in ritardo, restituito, consegnato, consegnato in ritardo), filtri per plesso, ordine e classe, CSV
   (`/export`); schermate `/segreteria/consegne` e `/segreteria/consegne/[id]`. Nel cruscotto «Oggi» della
   segreteria la riga «documenti in attesa» (`awaitedDocuments` di `GET /office/today`).
4. Promemoria e avvisi: DOC-26.
5. **Scadenze**: senza `deadline` la consegna prende quella proposta dal modello (`proposedDeadline`: il giorno
   `yearly` nel calendario dell'anno); la scuola la scrive o la cambia per ogni consegna.
6. **Carta**: `delivery_paper_records` (`dlp`, `paperRecordColumns()`): la segreteria registra il giorno in cui
   il documento è arrivato su carta, se il modello prende la carta (`checkPaperRecord`); conta come consegnato
   (anche in ritardo); si annulla con motivo. La stampa e la scansione restano di DOC-6.

Test: dominio `delivery-campaigns.test.ts` (13), `rls.test.ts` (+4), API e2e `delivery-campaigns.e2e.test.ts`
(7), web e2e `apps/web/e2e/deliveries.e2e.ts` con `expectAccessible`. Restano: referenti dei progetti
(DOC-12), le cattedre che cambiano docente a metà anno contano quella in corso alla scadenza (o quella che ha
già il documento), lo stato è calcolato a ogni lettura (nessuna fotografia alla chiusura).
