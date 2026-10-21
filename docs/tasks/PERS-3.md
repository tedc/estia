# PERS-3 — Limiti del CCNL come parametri della scuola

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `packages/domain/src/staff-requests.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `POST /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests`, poi `pnpm check`
- Fatto quando: un test e2e prova che la scuola cambia giorni di preavviso e limiti e che le
  domande li rispettano
