# REG-4 — Sciopero e assemblea tolgono le ore da firmare

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/today/today.service.ts`, `apps/api/src/class-events/class-events.service.ts`
- Esempio: le ore delle uscite tolte dal cruscotto in `apps/api/src/trips/trip-days.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/today src/class-events`, poi `pnpm check`
- Fatto quando: un test e2e prova che un'assemblea di classe dalla 3ª alla 4ª ora toglie quelle
  ore da `GET /me/today`
