# SCR-W1 — Gruppi di classe (religione, lingue, articolazioni) in segreteria

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `GET/POST /study-groups`, `POST /study-groups/:id/members`
- Mockup: —
- Esempio: `/segreteria/classi`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: si crea un gruppo e ci si aggiungono iscritti di una classe; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
