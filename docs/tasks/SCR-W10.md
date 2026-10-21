# SCR-W10 — Albo online

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/segreteria/albo`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: —
- Esempio: `/segreteria/anno`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: si pubblica e si ritira un atto con le date; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
