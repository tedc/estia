# SCR-W14 — Organi collegiali: convocazione, presenze, verbale durante la seduta, delibere

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/organi`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: `docs/design/mockup/Seduta.dc.html`
- Esempio: `/classi/[id]/scrutinio`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: si apre una seduta, si scrive il verbale per punto e si registra una delibera; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
