# CAL-5 — Giorni di preavviso e studenti per accompagnatore dall'API

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: media
- Chi: —
- File: `apps/api/src/bodies/bodies.controller.ts`, `apps/api/src/trips/trips.controller.ts`
- Esempio: `apps/api/src/families/families.controller.ts` (`POST /school/guardian-settings`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/bodies src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che la presidenza cambia `convocation_notice_days` e
  `students_per_companion` e che convocazioni e approvazioni delle uscite usano i valori nuovi
