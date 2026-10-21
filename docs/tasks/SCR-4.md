# SCR-4 — PDF della pagella

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts`
- Esempio: la specifica `apps/api/src/scrutiny/scr-4.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/scrutiny/scr-4.e2e.test.ts` (commento `// TASK SCR-4`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/scrutiny/outcomes.e2e.test.ts` (pagella: altro genitore ed escluso rifiutati).
