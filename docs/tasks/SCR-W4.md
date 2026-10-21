# SCR-W4 — Annullare un compito assegnato e un fuori classe

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `POST /homework-assignments/:id/cancel`, `POST /out-of-class/:id/cancel`
- Mockup: —
- Esempio: `apps/web/src/components/register/hours-table.tsx`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: dalla riga dell'ora e dall'appello; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
