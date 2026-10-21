# MEE-1 — Orari dei colloqui ricorrenti

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/meetings/meetings.service.ts`, `packages/domain/src/meetings.ts`
- Esempio: `apps/api/src/meetings/meetings.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/meetings`, poi `pnpm check`
- Fatto quando: un test e2e prova che «ogni martedì 10-11 a blocchi di 10 minuti» crea gli
  orari fino a una data, saltando le chiusure del calendario
