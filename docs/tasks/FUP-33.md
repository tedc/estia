# FUP-33 — Il modulo di convocazione mostra i giorni di preavviso dell'organo

- Priorità: P2
- Area: Organi (CONF-9)
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)/organi/page.tsx`, `apps/api/src/school-settings/school-settings.controller.ts` (`GET school/convocation-settings`)
- Esempio: il blocco del preavviso in `apps/web/src/app/(app)/segreteria/parametri/page.tsx`
- Controllo: un e2e Playwright in `apps/web/e2e/` con `expectAccessible`, poi `pnpm check`
- Fatto quando: Il modulo di convocazione mostra i giorni di preavviso del tipo di organo scelto, letti da `GET school/convocation-settings` e non scritti in pagina, al posto della scritta generica «meno preavviso di quello della scuola».

Aperto da CONF-9 (8/11).
