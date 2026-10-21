# DEL-2 — Presenze per punto all'ordine del giorno

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/bodies/bodies.service.ts`
- Esempio: il numero legale in `packages/domain/src/deliberations.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova che chi esce prima di un punto non conta nel numero legale di
  quella delibera
