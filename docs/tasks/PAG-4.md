# PAG-4 — Esito del pagamento notificato dal partner

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.controller.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: le rotte pubbliche in `apps/api/src/albo/public.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova che una callback firmata segna l'avviso pagato e una con firma
  sbagliata riceve 401
