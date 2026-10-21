# MEE-1 — Orari dei colloqui ricorrenti

- Priorità: P1
- Area: Colloqui e orario
- Livello: facile
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `packages/domain/src/meetings.ts`
- Esempio: la specifica `apps/api/src/meetings/mee-1.e2e.test.ts` (test saltati, `// TASK MEE-1`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/meetings/mee-1.e2e.test.ts` e fallo passare: `POST /meeting-slots/recurring` (giorno della settimana, dalle-alle, blocchi, da-a) crea i blocchi di ogni settimana saltando i giorni di chiusura e quelli già pubblicati; risponde `{ created, skippedDates }`; `range_too_long` 400 oltre un anno

Test di permesso negato che devono restare verdi: `apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`).
