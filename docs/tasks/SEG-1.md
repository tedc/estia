# SEG-1 — Copia di cattedre e orario al nuovo anno

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `apps/api/src/secretariat/secretariat.service.ts`
- Esempio: il passaggio d'anno in `apps/api/src/secretariat/secretariat.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/secretariat`, poi `pnpm check`
- Fatto quando: un test e2e prova che, a scelta, il passaggio d'anno copia cattedre e orario sulle
  classi nuove, con anteprima
