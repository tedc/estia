# SCR-W3 — Annullare un'attività di PCTO, un provvedimento, una nota sanitaria

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `POST /pcto-activities/:id/cancel`, `/disciplinary-measures/:id/cancel`, `/health-notes/:id/cancel`
- Mockup: —
- Esempio: `studenti/[id]` (Esoneri, «Annulla»)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: ogni voce ha «Annulla» con motivo per chi può; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
