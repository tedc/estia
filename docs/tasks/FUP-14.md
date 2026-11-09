# FUP-14 — E2e web di stampe e registro su carta

- Priorità: P2
- Area: Flussi ibridi (HYB-1, HYB-3, HYB-7, HYB-10, HYB-11)
- Livello: facile
- Chi: —
- File: `apps/web/e2e/admin.e2e.ts`, `apps/web/src/components/print-sheet.tsx`, `apps/web/src/components/collegial-signatures.tsx`, `apps/web/src/app/(app)/classi/[id]/ore`, `apps/web/src/app/(app)/segreteria/supplenze`
- Esempio: `supplenze: la segreteria segna «firmato sul foglio»` in `apps/web/e2e/admin.e2e.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: Prove Playwright in emulazione di stampa (`page.emulateMedia({ media: 'print' })`) su foglio firme delle circolari (HYB-3), foglio presenze e verbali con firme, tabellone (HYB-7), foglio del giorno (HYB-11), foglio delle supplenze con intestazione e «Stampato il … alle …» (HYB-1), e il flusso «firmata sul foglio» della segreteria.

Aperto da HYB-1, HYB-3, HYB-7, HYB-11 (9/11): nessun e2e delle stampe.
