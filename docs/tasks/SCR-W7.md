# SCR-W7 — Lezioni di un gruppo (religione, lingue) nel registro

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)`
- Endpoint: `POST /lessons` con `studyGroupId`
- Mockup: —
- Esempio: `apps/web/src/components/register/hours-table.tsx`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: il docente di un gruppo firma solo per il gruppo; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
