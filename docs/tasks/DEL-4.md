# DEL-4 — Delibera pubblicata all'albo

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/deliberations/deliberations.service.ts`, `apps/api/src/albo/albo.service.ts`
- Esempio: il collegamento a protocollo, delibera o circolare in `apps/api/src/albo/albo.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/deliberations src/albo`, poi `pnpm check`
- Fatto quando: un test e2e prova che una delibera approvata del consiglio d'istituto si pubblica
  all'albo in un passo, una volta


**Protocollo e albo**
