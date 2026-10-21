# SCR-5 — Elaborato di cittadinanza per comportamento 6

- Priorità: P1
- Area: Scrutini e recupero
- Livello: difficile
- Chi: —
- File: `packages/domain/src/outcomes.ts`, `apps/api/src/scrutiny/outcomes.service.ts`
- Esempio: le prove di recupero (`recovery_results`) in `apps/api/src/scrutiny/outcomes.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che con comportamento 6 l'esito di settembre richiede l'elaborato
  valutato; la norma resta «Da verificare» in `docs/decisions.md`
