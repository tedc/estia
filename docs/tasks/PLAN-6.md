# PLAN-6 — Promemoria delle scadenze dei piani

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: `GET /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-6.e2e.test.ts` (`// TASK PLAN-6`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (scadenze solo a presidenza e referente, mai il contenuto; `role_required` su `/school/plan-deadlines`)


**Pagamenti**

**Serve una migrazione (2026-10-21).** Il promemoria è una notifica di un tipo nuovo (valore dell'enum `notification_kind`) e va mandato una volta sola per scadenza: serve anche ricordare che è partito (una tabella o una colonna). Per questo il livello è salito a `difficile`.

Fatto il 8/11: `reminderDue` e `reminderRecipientsFor` nel dominio (giorni e destinatari scelti dalla scuola: `schools.plan_reminder_days`, 14, e `plan_reminder_to`, referente e coordinatore), tipo `plan_deadline`, tabella `plan_deadline_reminders` (una volta per scadenza), `POST /plan-deadlines/reminders` e giro quotidiano del worker; blocco «Promemoria delle scadenze dei piani» in Parametri. Migrazione da generare: vedi `INTEGRATION-NOTES.md`.
