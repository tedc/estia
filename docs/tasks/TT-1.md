# TT-1 — Orari delle ore per plesso

- Priorità: P1
- Area: Colloqui e orario
- Livello: difficile
- Chi: —
- File: `apps/api/src/timetable/day-hours.ts`, `packages/db/src/schema/timetable.ts`
- Esempio: `apps/api/src/timetable/timetable.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/timetable src/register`, poi `pnpm check`
- Fatto quando: un test e2e prova due plessi con la prima ora a orari diversi e i minuti dei
  ritardi ricavati dall'orario del plesso
