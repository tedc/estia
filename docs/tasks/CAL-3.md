# CAL-3 — Soglia delle proposte e `max_debt_subjects` dall'API

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.controller.ts`, `apps/api/src/scrutiny/scrutiny.service.ts`,
  `packages/contracts/src/scrutiny.ts`
- Esempio: `POST /school/calendar-settings` in `apps/api/src/calendar/calendar.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia `grade_proposal_threshold` e
  `max_debt_subjects`, che un docente riceve 403 e che l'esito dello scrutinio usa il valore nuovo
