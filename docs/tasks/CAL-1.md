# CAL-1 — Giorni di lezione aggiuntivi

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: difficile
- Chi: —
- File: `packages/domain/src/calendar.ts`, `packages/db/src/schema/calendar.ts`,
  `apps/api/src/calendar/calendar.service.ts`, `packages/contracts/src/calendar.ts`
- Esempio: le chiusure in `apps/api/src/calendar/calendar.service.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/calendar.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/calendar`, poi `pnpm check`
- Fatto quando: un test e2e prova che un sabato di recupero in una scuola dal lunedì al venerdì è
  giorno di lezione nel calendario, nel monte ore e in `GET /me/today`
