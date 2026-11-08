# CLI-1 — Client TypeScript generato dall'OpenAPI

- Priorità: P2
- Area: 
- Livello: media
- Chi: Claude
- File: un nuovo pacchetto in `packages/`, `.dependency-cruiser.cjs`
- Esempio: `packages/contracts`
- Controllo: `pnpm layers`, poi `pnpm check`
- Fatto quando: il client si genera da `/docs` e un test lo usa contro l'API di test

Fatto il 8/11: `packages/client` generato dall'OpenAPI (corpi e query descritti dagli schemi zod), `pnpm --filter @registro/client generate`, test di aggiornamento senza database e test e2e contro l'API di test (`apps/api/src/common/cli-1.e2e.test.ts`).
