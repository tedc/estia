# PAG-2 — Driver vero di `PaymentGateway`

- Priorità: P1
- Area: Pagamenti
- Livello: difficile
- Chi: —
- File: `apps/api/src/payment-gateway/payment-gateway.ts`, `apps/api/src/config.ts`
- Esempio: `apps/api/src/payment-gateway/fake.ts`; il contratto di ogni driver in
  `apps/api/src/payment-gateway/contract.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payment-gateway`, poi `pnpm check`
- Fatto quando: in `apps/api/src/payment-gateway/gateway.test.ts` la suite segnata
  `// TASK PAG-2` (oggi `describe.skip`) usa il driver del partner contro un suo server finto: togli
  lo skip e falla passare, `realPartner` compreso (un `open` ripetuto con lo stesso riferimento non
  apre una seconda posizione; `cancel` ripetuto non è un errore)

Livello alzato a `difficile` dalla revisione del 21/10: denaro e un servizio esterno. Le chiamate
al partner avvengono dentro la transazione degli avvisi; se la transazione fallisce, le posizioni
aperte si annullano presso il partner (`PaymentsService.create`, test
`apps/api/src/payments/partner-consistency.e2e.test.ts`): il driver vero deve rispettare lo stesso
test e rendere `cancel` idempotente. In produzione `PAYMENTS_DRIVER=fake` è rifiutato
(`apps/api/src/config.ts`).
