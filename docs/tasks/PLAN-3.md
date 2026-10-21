# PLAN-3 — Chi deve un piano prima di averne una versione

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/student-plans/plan-queries.ts`, `packages/db/src/schema/student-plans.ts`
- Esempio: le scadenze in `apps/api/src/student-plans/plan-cycle.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova che uno studente con certificazione L. 104/1992 o diagnosi DSA
  registrata compare tra chi deve un PEI o un PDP anche senza versioni
