# SCR-1 — Ricalcolo delle proposte dopo l'apertura

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.service.ts`
- Esempio: la specifica `apps/api/src/scrutiny/scr-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/scrutiny/scr-1.e2e.test.ts` (commento `// TASK SCR-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit