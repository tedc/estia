# SCR-2 — Giudizi di religione e dell'attività alternativa

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.service.ts`, `packages/domain/src/scrutiny.ts`
- Esempio: il comportamento in `packages/domain/src/scrutiny.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova un giudizio (non un voto) per chi si avvale e per chi fa
  l'attività alternativa, e nessuno per gli altri
