# PAG-2 — Driver vero di `PaymentGateway`

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payment-gateway/payment-gateway.ts`, `apps/api/src/config.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts`, `apps/api/src/payment-gateway/gateway.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payment-gateway`, poi `pnpm check`
- Fatto quando: un driver per il partner scelto con i test del contratto di `gateway.test.ts` verdi
  contro un server finto
