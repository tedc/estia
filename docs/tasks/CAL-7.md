# CAL-7 — Metodi di accesso della scuola dall'API

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: difficile
- Chi: —
- File: `apps/api/src/auth/routes.ts`, `packages/domain/src/sign-in.ts`
- Esempio: `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza toglie la password per i docenti e che un
  docente non può più entrare con la password
