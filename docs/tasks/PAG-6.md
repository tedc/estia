# PAG-6 — Rimborso di un avviso pagato

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/payments/payments.service.ts`, `packages/domain/src/payments.ts`
- Esempio: l'annullamento in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova un rimborso con motivo e autore, una volta, solo su un avviso pagato
