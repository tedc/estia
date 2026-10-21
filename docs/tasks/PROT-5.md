# PROT-5 — Registro di emergenza

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`, `packages/domain/src/protocol.ts`
- Esempio: `apps/api/src/protocol/protocol.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova le registrazioni di emergenza riportate nel registro ordinario con
  il collegamento tra i due numeri
