# PLAN-6 — Promemoria delle scadenze dei piani

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: `GET /school/plan-deadlines` in `apps/api/src/student-plans/plan-cycle.controller.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/student-plans`, poi `pnpm check`
- Fatto quando: un test prova che a N giorni dalla scadenza un promemoria va in coda al referente
  inclusione e al coordinatore


**Pagamenti**
