# PAG-7 — Rate (acconto e saldo) e stato per uscita

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/payments.ts`, `apps/api/src/payments/payments.service.ts`
- Esempio: lo stato per classe in `apps/api/src/payments/payments.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova un piano in due rate per i partecipanti di un viaggio e lo stato
  dei pagamenti per quel viaggio


**Piattaforma**
