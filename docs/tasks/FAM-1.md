# FAM-1 — Consenso dello studente maggiorenne per area

- Priorità: P1
- Area: Famiglie, consensi e uscite
- Livello: media
- Chi: —
- File: `packages/domain/src/guardianship.ts`, `apps/api/src/families/families.service.ts`
- Esempio: `adult_guardian_access` in `packages/domain/src/guardianship.ts`
- Controllo: `pnpm --filter @registro/domain exec vitest run src/guardianship.test.ts`,
  `pnpm --filter @registro/api exec vitest run src/families`, poi `pnpm check`
- Fatto quando: un test e2e prova che lo studente maggiorenne toglie ai genitori i voti ma lascia le
  comunicazioni, e che la scelta della scuola resta il default
