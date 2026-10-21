# SCR-W11 — Amministrazione trasparente

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/segreteria/trasparenza`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: —
- Esempio: `/segreteria/classi`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: le sezioni si aggiornano e mostrano la data; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
