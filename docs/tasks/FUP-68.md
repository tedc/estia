# FUP-68 — Client generato: risposte mancanti e rotte di accesso

- Priorità: P2
- Area: API (CLI-1)
- Livello: facile
- Chi: —
- File: `apps/api/src/*/*.controller.ts`, `packages/client/src/paths.ts`, `packages/contracts/src/index.ts`
- Esempio: `@ApiOkResponse({ schema: openApiSchema(AgendaSchema) })` in `apps/api/src/agenda/agenda.controller.ts`
- Controllo: `pnpm --filter @registro/client generate`, poi `pnpm check`
- Fatto quando: Le 272 rotte che oggi rispondono `unknown` nel client hanno `@ApiOkResponse` o `@ApiCreatedResponse`, area per area, anche in più commit. Le rotte `/api/auth/*` di better-auth entrano nell'OpenAPI o il documento del client dice come chiamarle.

Aperto da CLI-1 (8/11).
