# SCR-W21 — Scegliere la password dal link dell'invito

- Priorità: P1
- Area: Schermate della webapp
- Livello: facile
- Chi: —
- File: una pagina nuova `scegli-password` in `apps/web/src/app` (fuori da `(app)`: chi arriva non ha ancora una sessione)
- Endpoint: `POST /api/auth/reset-password` con `{ token, newPassword }` (Better Auth); il link
  dell'invito apre `/api/auth/reset-password/<token>?callbackURL=…/scegli-password`, che rimanda
  qui con `?token=…`
- Mockup: —
- Esempio: `apps/web/src/app/accedi` (pagina senza sessione)
- Controllo: `pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`, poi `pnpm check`
- Fatto quando: con `?token=` la pagina chiede due volte la password (almeno 12 caratteri), la
  manda, poi porta ad «Accedi»; con un token scaduto o già usato (400) dice di chiedere un nuovo
  invito alla segreteria; nessun errore di axe

Il token non va mai nei log né nell'URL dopo l'invio: dopo la risposta la pagina toglie `?token=`
dalla barra degli indirizzi (`history.replaceState`).
