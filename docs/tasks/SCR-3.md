# SCR-3 — Tabellone pubblicato alle famiglie

- Priorità: P1
- Area: Scrutini e recupero
- Livello: difficile
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts`, `apps/api/src/scrutiny/outcomes.controller.ts`
- Esempio: la specifica `apps/api/src/scrutiny/scr-3.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/scrutiny/scr-3.e2e.test.ts` (commento `// TASK SCR-3`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Test di permesso negato che devono restare verdi: `apps/api/src/scrutiny/outcomes.e2e.test.ts` (`not_your_class`, l'ultimo test «refuses … to who has no part»), `apps/api/src/families/families.e2e.test.ts` (`not_your_student`).
Regola di legge incerta: come si legge una sospensione del giudizio sul tabellone (indicazioni del Garante) è «Da verificare»: una voce in `docs/decisions.md`.

**Serve una migrazione (2026-10-21).** La pubblicazione del tabellone è un fatto da registrare (chi e quando): serve una colonna su `scrutinies` (per esempio `published_at`, `published_by`) con il suo `GRANT UPDATE`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: `POST scrutinies/:id/publish` (presidente del consiglio, scrutinio finale chiuso, una
volta) e `GET classes/:id/published-outcomes` (solo nome ed esito); `publishedOutcome` e
`tabelloneVisible` nel dominio con le scelte della scuola (`GET/POST school/tabellone-settings`:
giudizio sospeso «sospensione del giudizio» o «esito in attesa», giorni di pubblicazione); colonne
`scrutinies.published_at`/`published_by` e `schools.tabellone_suspension`/`tabellone_visible_days`;
pulsante «Pubblica alle famiglie» negli esiti, tabellone in `/famiglia/[sid]/pagelle`, blocco in
`/segreteria/parametri`; specifica `scr-3.e2e.test.ts` attiva, test in `packages/db/src/tabellone.test.ts`.
