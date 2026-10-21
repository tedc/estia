# SCR-W20 — Autorizzazioni alle uscite dal telefono della famiglia

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/famiglia/[sid]`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: `docs/design/mockup/FamigliaGiustifica.dc.html`
- Esempio: `apps/web/src/components/family.tsx` (`JustifyForm`)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: «Autorizzo / Non autorizzo» con scadenza; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
