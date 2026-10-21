# PAG-5 — Riconciliazione periodica e posizioni orfane

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`
- Esempio: `refresh` in `apps/api/src/payments/payments.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/payments/pag-5.e2e.test.ts` (`// TASK PAG-5`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/payments/payments.e2e.test.ts` (`role_required`) e `apps/api/src/payments/partner-consistency.e2e.test.ts`
