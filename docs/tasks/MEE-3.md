# MEE-3 — Colloqui online e promemoria

- Priorità: P1
- Area: Colloqui e orario
- Livello: difficile
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: la specifica `apps/api/src/meetings/mee-3.e2e.test.ts` (test saltati, `// TASK MEE-3`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/meetings/mee-3.e2e.test.ts` e fallo passare: un orario con `onlineUrl` (solo https) mostra il collegamento solo alla famiglia che ha prenotato e al docente; la prenotazione mette in coda un promemoria (`scheduledFor`, il giorno prima) che sparisce se la prenotazione è annullata

Test di permesso negato che devono restare verdi: `apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`, `already_booked`).

**Serve una migrazione (2026-10-21).** Il collegamento del colloquio online va salvato sull'orario (`meeting_slots.online_url` o simile, una colonna nuova). Il promemoria può usare il tipo di notifica `meeting` che c'è già, ma ha bisogno di un'ora d'invio, che la coda delle notifiche oggi non ha. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `meeting_slots.online_url` (solo https, visibile al docente e a chi ha prenotato), promemoria in coda con `notification_outbox.scheduled_for`, quando lo decide la scuola (`GET/POST school/meeting-reminder-settings`, default il giorno prima alle 18:00), tolto se la prenotazione si annulla. Migrazione: vedi `INTEGRATION-NOTES.md`.
