# PLAN-5 — Firma dello studente maggiorenne e dei componenti del GLO

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`
- Esempio: la firma della famiglia in `apps/api/src/student-plans/plan-cycle.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova la firma dello studente maggiorenne e la presenza registrata dei
  componenti del GLO senza account
