# SEG-1 — Copia di cattedre e orario al nuovo anno

- Priorità: P1
- Area: Segreteria
- Livello: facile
- Chi: —
- File: `apps/api/src/secretariat/secretariat.service.ts`
- Esempio: la specifica `apps/api/src/secretariat/seg-1.e2e.test.ts` (test saltati, già scritti)
- Controllo: `pnpm --filter @registro/api exec vitest run src/secretariat`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/secretariat/seg-1.e2e.test.ts` (commento `// TASK SEG-1`) e fallo passare;
  puoi aggiustare la specifica se serve, ma spiega perché nel commit

Livello proposto `facile` dopo la specifica: nessuna migrazione, nessun permesso nuovo, nessuna regola di legge.
