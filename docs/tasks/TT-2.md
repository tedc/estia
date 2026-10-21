# TT-2 — Monte ore personalizzato per studente

- Priorità: P1
- Area: Colloqui e orario
- Livello: media
- Chi: —
- File: `apps/api/src/students/validity.ts`, `packages/domain/src/attendance.ts`
- Esempio: `apps/api/src/students/validity.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/attendance.test.ts`, poi `pnpm check`
- Fatto quando: un test prova che uno studente con esonero o orario ridotto ha il proprio monte ore
  e il proprio limite di assenze
