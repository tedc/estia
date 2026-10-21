# SCR-3 — Tabellone pubblicato alle famiglie

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts`, `apps/api/src/scrutiny/outcomes.controller.ts`
- Esempio: `apps/api/src/scrutiny/outcomes.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che le famiglie della classe vedono solo «ammesso / non ammesso»
  (senza voti, indicazioni del Garante) dopo la pubblicazione e non prima
