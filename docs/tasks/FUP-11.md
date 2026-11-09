# FUP-11 — E2e web del personale: presenze ATA, ore eccedenti, certificati, decreti, allegati

- Priorità: P1
- Area: Personale
- Livello: facile
- Chi: —
- File: `apps/web/e2e/admin.e2e.ts`, `apps/web/e2e/teacher.e2e.ts`, `apps/web/src/app/(app)/segreteria/presenze`, `apps/web/src/app/(app)/segreteria/personale`, `apps/web/src/app/(app)/personale/page.tsx`
- Esempio: `sportello: il docente chiede le ferie` in `apps/web/e2e/admin.e2e.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: Prove Playwright con `expectAccessible` per `/segreteria/presenze` (PERS-13), `/segreteria/personale/ore-eccedenti` (PERS-14), emissione di un certificato (PERS-11), emissione di un decreto e blocchi dei conteggi (PERS-12), dialogo «Allegati» di una domanda (PERS-2) e domanda registrata da carta (HYB-9).

Aperto da PERS-2, PERS-11, PERS-12, PERS-13, PERS-14, HYB-9 (8-9/11): schermate senza e2e.
