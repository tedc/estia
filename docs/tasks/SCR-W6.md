# SCR-W6 — Lista di evacuazione a un'ora esatta

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `GET /classes/:id/evacuation-list?time=HH:MM`
- Mockup: —
- Esempio: `/classi/[id]/evacuazione`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: campo ora accanto alla scelta dell'ora; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
