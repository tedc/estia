# PLAN-6 — Promemoria delle scadenze dei piani

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: `GET /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-6.e2e.test.ts` (`// TASK PLAN-6`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (scadenze solo a presidenza e referente, mai il contenuto; `role_required` su `/school/plan-deadlines`)


**Pagamenti**
