# ALBO-3 — Referto di avvenuta pubblicazione

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/albo/albo.service.ts`, `apps/api/src/albo/albo.controller.ts`
- Esempio: il registro giornaliero in `apps/api/src/protocol/register.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/albo/albo-3.e2e.test.ts` (`// TASK ALBO-3`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/albo/albo.e2e.test.ts` (`albo_access_required`, `albo_publish_required`) e `apps/api/src/albo/public-access.e2e.test.ts`
