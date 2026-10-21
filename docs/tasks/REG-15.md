# REG-15 — Segnale delle note sanitarie nella lista di evacuazione

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `apps/api/src/safety/safety.service.ts`, `packages/contracts/src/safety.ts`
- Esempio: `apps/api/src/safety/safety.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety`, poi `pnpm check`
- Fatto quando: un test e2e prova che la lista dice «c'è una nota sanitaria» senza il contenuto, e
  che il contenuto lo legge solo chi è autorizzato
