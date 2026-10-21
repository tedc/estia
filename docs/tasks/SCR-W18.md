# SCR-W18 — Pagelle

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/famiglia/[sid]/pagelle`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: —
- Esempio: `apps/web/src/components/student-grades.tsx`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: la pagella del periodo chiuso si legge e si scarica; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
