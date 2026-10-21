# DEL-1 — Votazione segreta

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/deliberations.ts`, `apps/api/src/deliberations/deliberations.service.ts`
- Esempio: la votazione palese in `apps/api/src/deliberations/deliberations.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova una votazione segreta con i soli totali registrati
