# PLAN-1 — Vocabolario delle misure comuni

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/student-plans.ts`, `packages/contracts/src/student-plans.ts`
- Esempio: `PLAN_MEASURE_KINDS` in `apps/api/src/common/vocabulary.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-1.e2e.test.ts` (`// TASK PLAN-1`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/special-data.e2e.test.ts` (`special_data_denied`) e `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (`plan_signature_denied`, `body_role_required`)
