# CAL-8 — Soglia della sufficienza per scuola nel cruscotto

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: difficile
- Chi: —
- File: `apps/api/src/today/today.service.ts`, `packages/domain/src/today.ts`,
  `packages/db/src/schema/schools.ts`
- Esempio: `max_debt_subjects` in `packages/db/src/schema/schools.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/today`, poi `pnpm check`
- Fatto quando: un test e2e prova che con soglia 5,5 uno studente con media 5,8 non è più a
  rischio in `GET /me/today` (oggi la soglia è fissa a 6)
