# RUO-1 — Vista del referente PCTO

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/mandatory-hours/mandatory-hours.service.ts`, `packages/domain/src/permissions.ts`
- Esempio: il referente di Educazione civica in `apps/api/src/mandatory-hours/mandatory-hours.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che il referente PCTO vede le ore PCTO di tutte le classi e un
  docente qualsiasi riceve 403
