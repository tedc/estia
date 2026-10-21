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


Stato (21/10): la vista della pagella è pronta (`apps/web/src/components/report-card.tsx`, con
«Stampa») e si apre dal tabellone dello scrutinio chiuso. Per la famiglia manca l'elenco delle
pagelle: **bloccata da [WEBAPI-16](WEBAPI-16.md)**. Quando c'è, `/famiglia/[sid]/pagelle` elenca
le pagelle e apre `ReportCardView`.

Comando: `/nuova-schermata`.
