# RUO-2 — Elenco del solo personale

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`
- Esempio: la specifica `apps/api/src/people/ruo-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/people/ruo-2.e2e.test.ts` (commento `// TASK RUO-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/people/grant-roles.e2e.test.ts`, `apps/api/src/me/staff-roles.e2e.test.ts` (`role_required`).
