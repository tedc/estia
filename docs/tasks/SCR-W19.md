# SCR-W19 — Tutori senza accesso, deleghe al ritiro, consensi e uscite nella scheda della segreteria

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/segreteria/studenti/[id]`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: `docs/design/mockup/SegreteriaStudente.dc.html`
- Esempio: stessa pagina
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: le sezioni «Famiglia e persone autorizzate» e «Moduli e consensi» del mockup; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
