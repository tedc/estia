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
