# RUO-3 — Chi assegna i ruoli del personale non di dirigenza

- Priorità: P1
- Area: Segreteria
- Livello: media
- Chi: —
- File: `packages/domain/src/permissions.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `mayGrantRole` in `packages/domain/src/permissions.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` (oggi l'amministrazione del registro) e un test e2e
  che la prova
