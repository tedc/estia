# API-1 — Formato degli errori API uniforme

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/common/api-exception.filter.ts`, `packages/contracts/src/errors.ts`
- Esempio: `apps/api/src/common/api-errors.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/common`, poi `pnpm check`
- Fatto quando: un test prova che 400, 403, 404, 409 e 500 rispettano `ApiErrorSchema` con il
  `requestId`
