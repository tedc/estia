# MEE-3 — Colloqui online e promemoria

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: la specifica `apps/api/src/meetings/mee-3.e2e.test.ts` (test saltati, `// TASK MEE-3`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/meetings/mee-3.e2e.test.ts` e fallo passare: un orario con `onlineUrl` (solo https) mostra il collegamento solo alla famiglia che ha prenotato e al docente; la prenotazione mette in coda un promemoria (`scheduledFor`, il giorno prima) che sparisce se la prenotazione è annullata

Test di permesso negato che devono restare verdi: `apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`, `already_booked`).
