# ALBO-3 — Referto di avvenuta pubblicazione

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/albo/albo.service.ts`, `apps/api/src/albo/albo.controller.ts`
- Esempio: il registro giornaliero in `apps/api/src/protocol/register.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova il referto di un atto a fine pubblicazione, con date e impronta
