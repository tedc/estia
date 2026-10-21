# REC-1 — Prenotazione degli sportelli dagli studenti

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/support/support.service.ts`, `apps/api/src/support/support.controller.ts`
- Esempio: la specifica `apps/api/src/support/rec-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/support/rec-1.e2e.test.ts` (commento `// TASK REC-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/support/support.e2e.test.ts` (`role_required`, `not_your_course`), `apps/api/src/meetings/` (prenotazioni dei colloqui).
