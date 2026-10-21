# DEL-3 — Regole delle delibere come colonne della scuola

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `packages/domain/src/deliberations.ts`, `packages/db/src/schema/schools.ts`
- Esempio: `convocation_notice_days` in `packages/db/src/schema/schools.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations`, poi `pnpm check`
- Fatto quando: un test e2e prova un numero legale diverso deciso dal regolamento della scuola
