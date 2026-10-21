# PERS-2 — Sportello del personale: allegati alla domanda

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/attachments/owner-access.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: la specifica `apps/api/src/staff-requests/pers-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments src/staff-requests`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-2.e2e.test.ts` (commento `// TASK PERS-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/attachments/attachments.e2e.test.ts` (`attachment_access_denied`), `apps/api/src/staff-requests/staff-requests.e2e.test.ts` (`role_required`, `not_your_decision`, `own_request`).
