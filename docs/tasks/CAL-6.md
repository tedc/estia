# CAL-6 — Scala dei voti dall'API

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: media
- Chi: —
- File: `apps/api/src/structure/structure.controller.ts`, `packages/contracts/src/structure.ts`
- Esempio: `apps/api/src/calendar/calendar.controller.ts` (`POST /school/calendar-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia il valore di «+» e «-» e che i voti già
  dati non cambiano
