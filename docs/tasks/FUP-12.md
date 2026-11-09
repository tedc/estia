# FUP-12 — E2e web di MOF, nomine e rendiconto precompilato

- Priorità: P2
- Area: Compensi (COMP-1…4)
- Livello: facile
- Chi: —
- File: `apps/web/e2e/admin.e2e.ts`, `apps/web/src/app/(app)/segreteria/mof`, `apps/web/src/app/(app)/segreteria/nomine`
- Esempio: `organigramma: la presidenza lo pubblica` in `apps/web/e2e/admin.e2e.ts`
- Controllo: le nuove prove Playwright verdi in dev (giorno feriale), poi `pnpm check`
- Fatto quando: Una prova Playwright copre la voce del fondo con le sue fonti, la nomina accettata dalla persona e il rendiconto che parte precompilato, con `expectAccessible` sulle due schermate.

Aperto da COMP-4 (8/11): nessun e2e web di MOF e nomine.
