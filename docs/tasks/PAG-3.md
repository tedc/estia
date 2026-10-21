# PAG-3 — Avviso stampabile con QR code e ricevuta

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `apps/api/src/payments/payments.controller.ts`
- Esempio: `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova il PDF dell'avviso con i dati dell'ente creditore e il QR code, e la
  ricevuta di un avviso pagato
