# AUTH-3 — Pulsanti SPID e CIE con la grafica ufficiale

- Priorità: P1
- Area: Accesso e identità
- Livello: facile
- Chi: —
- File: `apps/web/src/app/accedi/page.tsx`, `apps/web/public`
- Esempio: `apps/web/src/app/accedi/page.tsx` (oggi pulsanti testuali)
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi
  `pnpm check`
- Fatto quando: la pagina di accesso mostra i pulsanti delle linee guida AgID, con testo
  alternativo e uso da tastiera
