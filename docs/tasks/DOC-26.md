# DOC-26 — Promemoria e avvisi delle consegne dei documenti

- Priorità: P1
- Area: Documenti › Consegna
- Livello: media
- Chi: —
- File: promemoria dei piani in `apps/api/src/worker/plan-reminders.ts` e
  `apps/api/src/student-plans/plan-deadlines.ts`, `apps/api/src/common/notify.ts` (`notify`, `remind`,
  `dropReminders`), `NOTIFICATION_KINDS` in `packages/domain/src/vocabulary.ts`, le campagne di DOC-4
- Esempio: i promemoria mai ripetuti dei piani (PLAN-6) con l'ora scelta dalla scuola (FUP-19)
- Controllo: e2e dell'API (promemoria una volta sola, nessun promemoria dopo la consegna o la chiusura della
  campagna, avvisi di consegna, restituzione e approvazione), poi `pnpm check`

Deciso dall'umano il 20/11: i documenti vanno alla segreteria didattica dentro il registro, non per email; chi
deve consegnare va avvisato dal registro. Viene da DOC-4 (divisa perché troppo grande): si fa dopo DOC-4.

Fatto quando:

1. **Promemoria**: giorni prima della scadenza scelti dalla scuola (valore iniziale: 7 e 1), mai ripetuti,
   all'ora scelta dalla scuola; un gruppo nuovo in `apps/api/src/school-settings/criteria.ts` con la sua
   schermata, sul modello di `MEETING_REMINDER` (stesso file) e di `PlanReminderSettings` in
   `apps/api/src/student-plans/plan-deadlines.ts`.
2. **Avvisi** a chi consegna (restituzione con motivo, approvazione) e all'ufficio (consegna arrivata), con i
   tipi nuovi in fondo a `NOTIFICATION_KINDS`; i client tollerano valori sconosciuti.
3. **Niente dati nell'avviso**: solo il titolo del modello e il collegamento, come gli avvisi dei piani.
4. Consegna o chiusura della campagna tolgono i promemoria ancora in coda (`dropReminders`).
