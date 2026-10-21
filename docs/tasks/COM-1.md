# COM-1 — Paginazione di `GET /me/communications`

- Priorità: P1
- Area: Comunicazioni e circolari
- Livello: facile
- Chi: —
- File: `apps/api/src/communications/communications.service.ts`, `packages/contracts/src/communications.ts`
- Esempio: la specifica `apps/api/src/communications/com-1.e2e.test.ts` (test saltati, `// TASK COM-1`)
- Controllo: `pnpm --filter @registro/api exec vitest run src/communications`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/communications/com-1.e2e.test.ts` e fallo passare: con `?limit=` la risposta è `{ items, nextCursor }` con un cursore stabile (`invalid_cursor` 400 se rotto); senza `limit` resta l'array di oggi, così webapp e test esistenti non si rompono
