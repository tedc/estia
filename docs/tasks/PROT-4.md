# PROT-4 — Fascicoli

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/protocol.ts`, `apps/api/src/protocol/protocol.service.ts`
- Esempio: `apps/api/src/textbooks/` (modulo completo)
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un test e2e prova un fascicolo sulla classificazione del titolario con le
  registrazioni collegate
