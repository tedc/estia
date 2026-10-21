# ALBO-6 — Atti con dati oscurati in due versioni

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/albo/albo.service.ts`, `packages/db/src/schema/albo.ts`
- Esempio: `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che il pubblico scarica la versione oscurata e la segreteria
  l'originale


**Piani (PEI, PDP, PFI)**
