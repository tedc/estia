# PAG-5 — Riconciliazione periodica e posizioni orfane

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`
- Esempio: `refresh` in `apps/api/src/payments/payments.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test prova che la riconciliazione aggiorna gli avvisi aperti e annulla presso il
  partner le posizioni aperte da una transazione fallita
