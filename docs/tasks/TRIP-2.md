# TRIP-2 — Ore svolte dagli accompagnatori

- Priorità: P1
- Area: Famiglie, consensi e uscite
- Livello: difficile
- Chi: —
- File: `apps/api/src/trips/trips.service.ts`, `packages/db/src/schema/trips.ts`
- Esempio: la banca delle ore in `apps/api/src/cover/cover.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che le ore fuori orario di un accompagnatore sono registrate per
  docente e uscita (il compenso resta fuori)
