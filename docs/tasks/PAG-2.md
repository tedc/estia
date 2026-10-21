# PAG-2 — Driver vero di `PaymentGateway`

- Priorità: P1
- Area: Pagamenti
- Livello: difficile
- Chi: —
- File: `apps/api/src/payment-gateway/payment-gateway.ts`, `apps/api/src/config.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts`, `apps/api/src/payment-gateway/gateway.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payment-gateway`, poi `pnpm check`
- Fatto quando: un driver per il partner scelto con i test del contratto di `gateway.test.ts` verdi
  contro un server finto

Livello alzato a `difficile` dalla revisione del 21/10: denaro e un servizio esterno. Le chiamate
al partner avvengono dentro la transazione degli avvisi; se la transazione fallisce, le posizioni
aperte si annullano presso il partner (`PaymentsService.create`, test
`apps/api/src/payments/partner-consistency.e2e.test.ts`): il driver vero deve rispettare lo stesso
test e rendere `cancel` idempotente. In produzione `PAYMENTS_DRIVER=fake` è rifiutato
(`apps/api/src/config.ts`).
