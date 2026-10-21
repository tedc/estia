# TXB-1 — Tetti di spesa dei libri per scuola

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: `packages/domain/src/textbooks.ts`, `apps/api/src/textbooks/textbooks.service.ts`
- Esempio: `booksCost` in `packages/domain/src/textbooks.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/textbooks`, poi `pnpm check`
- Fatto quando: un test e2e prova l'avviso di superamento del tetto per anno di corso (DM 43/2012,
  «Da verificare»)
