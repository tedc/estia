# RUO-1 — Vista del referente PCTO

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/mandatory-hours/mandatory-hours.service.ts`, `packages/domain/src/permissions.ts`
- Esempio: la specifica `apps/api/src/mandatory-hours/ruo-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/mandatory-hours/ruo-1.e2e.test.ts` (commento `// TASK RUO-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/me/staff-roles.e2e.test.ts` (capacità di ogni ruolo, elenchi esatti), `apps/api/src/mandatory-hours/mandatory-hours.e2e.test.ts` (`not_your_class`), `apps/api/src/people/grant-roles.e2e.test.ts`.
