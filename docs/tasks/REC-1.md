# REC-1 — Prenotazione degli sportelli dagli studenti

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/support/support.service.ts`, `apps/api/src/support/support.controller.ts`
- Esempio: le prenotazioni dei colloqui in `apps/api/src/meetings/meetings.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: un test e2e prova che uno studente prenota un incontro di sportello fino alla
  capienza e che il successivo riceve 409
