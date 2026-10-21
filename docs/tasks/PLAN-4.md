# PLAN-4 — Notifica alla famiglia di una versione da firmare

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/student-plans/plan-4.e2e.test.ts` (`// TASK PLAN-4`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/student-plans/plan-cycle.e2e.test.ts` (`plan_signature_denied`, tutore escluso fuori dal GLO), `apps/api/src/worker/deliver.e2e.test.ts` (tutore escluso: `skipped`)

**Serve una migrazione (2026-10-21).** Il tipo di notifica nuovo è un valore nuovo dell'enum Postgres `notification_kind`. Per questo il livello è salito a `difficile`.
