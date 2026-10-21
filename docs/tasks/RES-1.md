# RES-1 — Prenotazioni ricorrenti, approvazione e orario

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `apps/api/src/resources/resources.service.ts`, `packages/domain/src/bookings.ts`
- Esempio: `apps/api/src/resources/resources.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/resources`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/resources/res-1.e2e.test.ts` (`// TASK RES-1`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/resources/resources.e2e.test.ts` (`role_required`, `not_your_booking`, `overlaps`)
