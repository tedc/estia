# PERS-2 — Sportello del personale: allegati alla domanda

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `apps/api/src/attachments/owner-access.ts`, `packages/domain/src/vocabulary.ts`
- Esempio: la specifica `apps/api/src/staff-requests/pers-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments src/staff-requests`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-2.e2e.test.ts` (commento `// TASK PERS-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/attachments/attachments.e2e.test.ts` (`attachment_access_denied`), `apps/api/src/staff-requests/staff-requests.e2e.test.ts` (`role_required`, `not_your_decision`, `own_request`).

**Serve una migrazione (2026-10-21).** Il proprietario di un allegato ha un tipo dall'enum Postgres `attachment_owner_kind` (`ATTACHMENT_OWNER_KINDS`), che non ha `staff_request`: aggiungerlo è un `ALTER TYPE … ADD VALUE`, più la regola di lettura in `apps/api/src/attachments/owner-access.ts`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tipo di allegato `staff_request` (in fondo a `ATTACHMENT_OWNER_KINDS`), regola in `owner-access.ts` (allega il richiedente finché la domanda attende; leggono lui e chi decide secondo `decider_role`), «Allegati» in `/personale` e `/segreteria/personale`. Migrazione: `ALTER TYPE … ADD VALUE 'staff_request'` (vedi le note di integrazione).
