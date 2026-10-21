# REG-5 — Gruppi e docente dell'attività alternativa alla religione

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `apps/api/src/presence/arrangements.service.ts`, `packages/db/src/schema/presence.ts`
- Esempio: `apps/api/src/presence/arrangements.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/presence`, poi `pnpm check`
- Fatto quando: un test e2e prova che gli studenti con attività alternativa sono in un gruppo con
  il suo docente e compaiono nel suo appello
