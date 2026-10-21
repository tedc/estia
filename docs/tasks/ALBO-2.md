# ALBO-2 — Limiti di frequenza sulle rotte pubbliche

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/main.ts`, `apps/api/src/albo/public.controller.ts`
- Esempio: `apps/api/src/config.ts` (parametri validati all'avvio)
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova 429 oltre il limite sulle rotte pubbliche, con il limite in
  configurazione
