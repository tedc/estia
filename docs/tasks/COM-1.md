# COM-1 — Paginazione di `GET /me/communications`

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: media
- Chi: —
- File: `apps/api/src/communications/communications.service.ts`, `packages/contracts/src/communications.ts`
- Esempio: la regola in `docs/rules/api-conventions.md` (`?limit=&cursor=`, `{ items, nextCursor }`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: un test e2e prova due pagine senza buchi né doppioni
