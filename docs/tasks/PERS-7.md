# PERS-7 — Ferie dei docenti nei periodi di lezione e visita fiscale

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `packages/domain/src/staff-requests.ts`, `docs/decisions.md`
- Esempio: la specifica `apps/api/src/staff-requests/pers-7.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/domain exec vitest run src/staff-requests.test.ts`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/staff-requests/pers-7.e2e.test.ts` (commento `// TASK PERS-7`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Regola di legge incerta: il limite di 6 giorni (CCNL 2007, art. 13, c. 9) diventa un parametro della scuola (`holidayLessonDaysPerYear`), con una voce «Da verificare» in `docs/decisions.md`; nella stessa voce la decisione sulla richiesta di visita fiscale.
