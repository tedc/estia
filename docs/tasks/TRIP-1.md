# TRIP-1 — Accompagnatore in più per studenti con disabilità

- Priorità: P1
- Area: Famiglie, consensi e uscite
- Livello: media
- Chi: —
- File: `packages/domain/src/trips.ts`, `apps/api/src/trips/trips.service.ts`
- Esempio: `packages/domain/src/trips.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/trips`, poi `pnpm check`
- Fatto quando: un test e2e prova che l'approvazione è rifiutata senza l'accompagnatore in più
  quando partecipa uno studente con PEI (senza esporre il PEI)
