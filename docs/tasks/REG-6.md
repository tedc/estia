# REG-6 — Verifiche: tipi che contano e verifiche per gruppo

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/agenda/agenda.service.ts`, `packages/domain/src/assessments.ts`
- Esempio: `apps/api/src/agenda/agenda.e2e.test.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/assessments.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/agenda`, poi `pnpm check`
- Fatto quando: un test prova che la scuola sceglie quali tipi contano nel limite giornaliero e che
  una verifica di un gruppo (lingue, articolazioni) conta solo per i suoi studenti
