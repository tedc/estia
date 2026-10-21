# SCR-2 — Giudizi di religione e dell'attività alternativa

- Priorità: P1
- Area: Scrutini e recupero
- Livello: difficile
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.service.ts`, `packages/domain/src/scrutiny.ts`
- Esempio: la specifica `apps/api/src/scrutiny/scr-2.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/scrutiny/scr-2.e2e.test.ts` (commento `// TASK SCR-2`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/scrutiny/scrutiny.e2e.test.ts` (`not_your_class`, `council_chair_required`), `apps/api/src/presence/arrangements.e2e.test.ts` (`role_required`, `not_your_class`).
Regola di legge incerta: la scala dei giudizi (insufficiente … ottimo) diventa un parametro della scuola, con una voce «Da verificare» in `docs/decisions.md` (DPR 122/2009, art. 2).

**Serve una migrazione (2026-10-21).** Un giudizio è un testo o una voce di una scala (`insufficiente … ottimo`), non un voto da 1 a 10: `scrutiny_grades` ha solo `proposed_grade smallint` con il controllo 1-10. Serve una colonna (per esempio `judgement`) o una tabella. Per questo il livello è salito a `difficile`.
