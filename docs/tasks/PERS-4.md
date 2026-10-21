# PERS-4 — Limiti per persona e saldo dei giorni residui

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `packages/domain/src/staff-requests.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: `packages/domain/src/staff-requests.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/staff-requests.test.ts`, poi `pnpm check`
- Fatto quando: un test prova il saldo di ferie e permessi dato anzianità, orario settimanale e
  part-time, e una domanda oltre il saldo è rifiutata
