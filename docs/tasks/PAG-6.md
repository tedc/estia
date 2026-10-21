# PAG-6 — Rimborso di un avviso pagato

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `packages/domain/src/payments.ts`
- Esempio: l'annullamento in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-6.e2e.test.ts` (`// TASK PAG-6`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`, `not_your_student`, `notice_paid`)
