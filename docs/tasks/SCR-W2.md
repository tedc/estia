# SCR-W2 — Ritiro o trasferimento in uscita nella scheda della segreteria

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `POST /enrollments/:id/end`
- Mockup: —
- Esempio: `/segreteria/studenti/[id]` (Cambia classe)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: lo studente sparisce dalla classe dal giorno dopo e lo storico resta; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
