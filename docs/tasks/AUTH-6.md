# AUTH-6 — Passaggio di consegne tra dirigenti

- Priorità: P1
- Area: Accesso e identità
- Livello: difficile
- Chi: —
- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`,
  `packages/domain/src/permissions.ts`
- Esempio: `apps/api/src/people/grant-roles.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: un test e2e prova che il dirigente uscente (o l'amministrazione della piattaforma
  per una reggenza) passa il ruolo al nuovo dirigente con data, in `audit_log`, senza toccare il
  database a mano
