# PAG-4 — Esito del pagamento notificato dal partner

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.controller.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: le rotte pubbliche in `apps/api/src/albo/public.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-4.e2e.test.ts` (`// TASK PAG-4`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`) e `apps/api/src/payments/partner-consistency.e2e.test.ts`

Rotta pubblica senza sessione: firma HMAC obbligatoria, confronto a tempo costante, limite di frequenza come le pagine pubbliche (`PUBLIC_RATE_LIMIT`).
