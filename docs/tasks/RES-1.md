# RES-1 — Prenotazioni ricorrenti, approvazione e orario

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `apps/api/src/resources/resources.service.ts`, `packages/domain/src/bookings.ts`
- Esempio: `apps/api/src/resources/resources.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/resources`, poi `pnpm check`
- Fatto quando: un test e2e prova una prenotazione «ogni martedì» e il rifiuto di un laboratorio già
  occupato da una lezione dell'orario
