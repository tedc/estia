# CAL-4 — Soglie di rischio delle statistiche per scuola

- Priorità: P1
- Area: Calendario e parametri della scuola
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/schools.ts`, `apps/api/src/statistics/statistics.service.ts`,
  `packages/contracts/src/statistics.ts`
- Esempio: `DEFAULT_RISK_THRESHOLDS` in `packages/domain/src/statistics.ts`; endpoint come
  `POST /school/messaging-settings` in `apps/api/src/messages/messages.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/statistics`, poi `pnpm check`
- Fatto quando: colonne nuove con migrazione additiva e un test e2e che prova che con soglie più
  basse uno studente entra nell'elenco del rischio
