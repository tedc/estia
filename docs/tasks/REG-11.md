# REG-11 — Ore obbligatorie: soglie per scuola dall'API

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `apps/api/src/mandatory-hours/mandatory-hours.controller.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `apps/api/src/calendar/calendar.controller.ts` (`POST /school/calendar-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia le soglie di Educazione civica e
  orientamento e che il monte ore della classe le usa
