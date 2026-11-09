# FUP-15 — E2e web: modulo pubblico MAD, categorie di nota, monte ore, studente maggiorenne

- Priorità: P2
- Area: Copertura e2e
- Livello: facile
- Chi: —
- File: `apps/web/e2e/demo-school.ts`, `apps/web/e2e/global-setup.ts`, `apps/web/e2e/family.e2e.ts`, `apps/web/e2e/admin.e2e.ts`, `apps/web/src/app/(app)/segreteria/mad`, `apps/web/src/app/(app)/segreteria/parametri/personal-minutes-block.tsx`
- Esempio: i dati inventati di `apps/web/e2e/demo-school.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: La scuola di prova riceve una categoria di nota e uno studente maggiorenne (dati inventati). Prove Playwright con `expectAccessible` per: modulo pubblico `/scuole/[codice]/mad` (PERS-10); nota con categoria (CONF-5); blocchi del monte ore personale in Parametri e nella scheda studente (TT-2); firma del piano e scelta su cosa vedono i genitori da studente maggiorenne (PLAN-5, FAM-1).

Aperto da CONF-5, TT-2, PLAN-5, PERS-10 (8-9/11).
