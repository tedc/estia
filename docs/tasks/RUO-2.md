# RUO-2 — Elenco del solo personale

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `GET /members` in `apps/api/src/people/people.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'area del personale elenca docenti e ATA senza famiglie e
  studenti
