# PAG-3 — Avviso stampabile con QR code e ricevuta

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `apps/api/src/payments/payments.controller.ts`
- Esempio: `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-3.e2e.test.ts` (`// TASK PAG-3`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`, `payments_not_visible`)

Il formato dell'avviso e del QR code segue le specifiche pagoPA («Avviso di pagamento»): fonte in `docs/decisions.md`.
