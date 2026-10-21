# SCR-W8 — Circolari: bozza, firma del DS, numero, protocollo, pubblicazione, presa visione e chi man

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: `apps/web/src/app/(app)` (rotta `/segreteria/circolari`, oggi `ComingSoon`)
- Endpoint: vedi il controller del modulo in `apps/api/src`
- Mockup: `docs/design/mockup/Circolare.dc.html`
- Esempio: `/comunicazioni/nuova` e `/comunicazioni/[id]`
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: una circolare va da bozza a pubblicata con l'iter visibile; voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa fare, nessun errore di axe


Comando: `/nuova-schermata`.
