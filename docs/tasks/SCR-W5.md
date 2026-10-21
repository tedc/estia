# SCR-W5 — Accettare una giustificazione in deroga (coordinatore)

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `POST /justifications/:id/accept` con `countsAsDerogation`
- Mockup: —
- Esempio: `/oggi` (Da sistemare)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: casella «Rientra nelle deroghe» accanto ad «Accetta»; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
