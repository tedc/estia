# WEB-10 — Segreteria: iscrizioni, passaggio d'anno, importazioni

- Priorità: P1
- Area: Interfaccia web
- Livello: facile
- Chi: —
- File: pagine nuove in `apps/web/src/app`
- Esempio: `apps/web/src/app/(app)/segreteria`
- Controllo: `pnpm --filter @registro/web typecheck`, `pnpm --filter @registro/web build`, poi `pnpm check`
- Fatto quando: la segreteria crea la struttura, importa un CSV con anteprima, cambia classe a uno
  studente e fa il passaggio d'anno con anteprima; provato in un browser
