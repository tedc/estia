# PLAN-1 — Vocabolario delle misure comuni

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/student-plans.ts`, `packages/contracts/src/student-plans.ts`
- Esempio: `PLAN_MEASURE_KINDS` in `apps/api/src/common/vocabulary.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/common src/student-plans`, poi `pnpm check`
- Fatto quando: un elenco di misure frequenti (con codice stabile) è proposto alla scrittura e un test
  prova che domain e contracts coincidono
