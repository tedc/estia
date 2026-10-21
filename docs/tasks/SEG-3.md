# SEG-3 — Ritiro entro il 15 marzo

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `packages/domain/src/secretariat.ts`, `apps/api/src/students/validity.ts`
- Esempio: `packages/domain/src/secretariat.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/secretariat.test.ts`, poi `pnpm check`
- Fatto quando: un test prova l'effetto del ritiro entro il 15 marzo sulla validità e sullo
  scrutinio (C.M. 20/2011, «Da verificare» in `docs/decisions.md`)
