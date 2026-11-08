# SCR-1 — Ricalcolo delle proposte dopo l'apertura

- Priorità: P1
- Area: Scrutini e recupero
- Livello: difficile
- Chi: Claude (8/11)
- File: `apps/api/src/scrutiny/scrutiny.service.ts`
- Esempio: la specifica `apps/api/src/scrutiny/scr-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/scrutiny/scr-1.e2e.test.ts` (commento `// TASK SCR-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

**Serve una migrazione (2026-10-21).** Ricalcolare vuol dire riscrivere `scrutiny_grades.average`, ma `registro_app` può aggiornare solo `proposed_grade`, `updated_by` e `updated_at` (`packages/db/drizzle/0018_scrutiny_rls.sql`). Serve il `GRANT UPDATE (average)` (e forse una colonna con l'ora del ricalcolo). Per questo il livello è salito a `difficile`.

Fatto il 8/11: `POST scrutinies/:id/recompute` (chi presiede il consiglio; `scrutiny_closed` dopo la chiusura) ricalcola medie e proposte con `recomputeProposal` del dominio; le proposte scritte dal docente restano o sono sostituite secondo `schools.scrutiny_recompute_keeps_edited` (`recomputeKeepsEdited` di `/school/scrutiny-settings`, blocco «Scrutini» in Parametri); `scrutiny_grades.recomputed_at`. Spec senza skip, con un secondo blocco per la scelta della scuola. Migrazione da generare (vedi le note di integrazione del ramo).
