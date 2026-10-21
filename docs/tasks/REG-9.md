# REG-9 — Provvedimenti: organo di garanzia e ricorso

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `apps/api/src/discipline/discipline.service.ts`, `packages/db/src/schema/discipline.ts`
- Esempio: `apps/api/src/discipline/discipline.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/discipline`, poi `pnpm check`
- Fatto quando: un test e2e prova il ricorso all'organo di garanzia con la decisione registrata una
  volta
