# FUP-22 — Proposte di voto in attesa nella scheda «Voti»

- Priorità: P2
- Area: Strumenti esterni (PRV-2)
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/classi/[id]/voti/page.tsx`, `apps/web/src/app/(app)/strumenti/page.tsx`, `apps/api/src/grade-proposals/grade-proposals.controller.ts`
- Esempio: le proposte in `/strumenti`
- Controllo: un e2e Playwright in `apps/web/e2e/` con `expectAccessible`, poi `pnpm check`
- Fatto quando: La scheda «Voti» della classe dice al docente quante proposte di voto degli strumenti esterni aspettano la sua conferma e porta alla pagina `/strumenti`; niente di più (i punti restano fuori da studenti e famiglie).

Aperto da PRV-2 (8/11).
