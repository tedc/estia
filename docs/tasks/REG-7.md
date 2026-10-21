# REG-7 — Supplente che svolge la propria materia

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/substitutions/substitutions.service.ts`, `packages/domain/src/lessons.ts`
- Esempio: `apps/api/src/substitutions/substitutions.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/substitutions`, poi `pnpm check`
- Fatto quando: un test e2e prova che il supplente firma con la propria materia e che la lezione
  conta per quella materia e non per quella del titolare
