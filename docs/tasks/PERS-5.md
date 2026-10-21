# PERS-5 — Delega del DS al vicario

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `packages/domain/src/permissions.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`
- Esempio: `apps/api/src/me/staff-roles.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/staff-requests src/me`, poi `pnpm check`
- Fatto quando: un test e2e prova che con una delega datata il vicario decide le domande dei
  docenti, e senza delega no
