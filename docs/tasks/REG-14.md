# REG-14 — Lista di evacuazione per plesso o per scuola

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/safety/safety.service.ts`, `apps/api/src/safety/safety.controller.ts`
- Esempio: `apps/api/src/safety/safety.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety`, poi `pnpm check`
- Fatto quando: un test e2e prova la lista di tutto un plesso in un momento, con gli studenti fuori
  classe e in uscita nel posto giusto
