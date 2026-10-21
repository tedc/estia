# PROT-6 — Registrazioni riservate

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`, `packages/db/src/schema/protocol.ts`
- Esempio: la visibilità ristretta in `apps/api/src/discipline/discipline.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova che una registrazione riservata la leggono solo DS, DSGA e chi è
  indicato (oggi tutta la segreteria legge ogni voce)
