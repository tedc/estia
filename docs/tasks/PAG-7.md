# PAG-7 — Rate (acconto e saldo) e stato per uscita

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/payments.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: lo stato per classe in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-7.e2e.test.ts` (`// TASK PAG-7`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`, `payments_not_visible`)


**Piattaforma**
