# CON-1 — Moduli che richiedono entrambi i genitori

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: `packages/domain/src/consents.ts`, `apps/api/src/consents/consents.service.ts`
- Esempio: `apps/api/src/consents/consents.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/consents`, poi `pnpm check`
- Fatto quando: un test e2e prova che un modulo «entrambi i genitori» resta in attesa finché non
  rispondono tutti e due (c.c., art. 316, «Da verificare»)
