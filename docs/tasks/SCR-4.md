# SCR-4 — PDF della pagella

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts`
- Esempio: i dati della pagella in `apps/api/src/scrutiny/outcomes.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che la famiglia scarica un PDF della pagella a scrutinio chiuso
  (tipo PDF) e riceve 403 per un altro studente
