# REG-12 — Orientamento extracurricolare nelle classi I e II

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `packages/domain/src/mandatory-hours.ts`, `apps/api/src/mandatory-hours/mandatory-hours.service.ts`
- Esempio: le ore PCTO per studente in `packages/db/src/schema/pcto.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/mandatory-hours`, poi `pnpm check`
- Fatto quando: un test e2e prova che ore di orientamento fuori orario si registrano e contano nel
  monte delle classi I e II
