# PLAN-2 — Allegati e conservazione dei piani

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/attachments/owner-access.ts`, `docs/compliance/gdpr.md`
- Esempio: i permessi dell'atto in `apps/api/src/attachments/owner-access.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/attachments`, poi `pnpm check`
- Fatto quando: un test e2e prova un allegato a una versione di PEI con l'accesso ristretto del PEI;
  i tempi di conservazione concordati con il DPO sono in `docs/compliance/gdpr.md`
