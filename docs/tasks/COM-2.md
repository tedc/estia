# COM-2 — Sciopero: servizi garantiti comunicati alle famiglie

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: media
- Chi: —
- File: `apps/api/src/communications/circulars.service.ts`
- Esempio: il riepilogo delle adesioni in `apps/api/src/communications/circulars.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova che dalle adesioni la presidenza pubblica alle famiglie delle
  classi toccate una comunicazione con le ore non garantite
