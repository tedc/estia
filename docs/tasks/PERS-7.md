# PERS-7 — Ferie dei docenti nei periodi di lezione e visita fiscale

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `packages/domain/src/staff-requests.ts`, `docs/decisions.md`
- Esempio: `packages/domain/src/staff-requests.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/staff-requests.test.ts`, poi `pnpm check`
- Fatto quando: un test prova il limite delle ferie nei giorni di lezione (art. 13, c. 9) e la
  richiesta di visita fiscale ha una decisione in `docs/decisions.md`
