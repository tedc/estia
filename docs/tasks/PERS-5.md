# PERS-5 — Delega del DS al vicario

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `packages/domain/src/permissions.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: la specifica `apps/api/src/staff-requests/pers-5.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests src/me`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-5.e2e.test.ts` (commento `// TASK PERS-5`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/staff-requests/staff-requests.e2e.test.ts` (`not_your_decision`, `own_request`), `apps/api/src/me/staff-roles.e2e.test.ts` (capacità), `apps/api/src/people/grant-roles.e2e.test.ts` (nessuna autoassegnazione).
