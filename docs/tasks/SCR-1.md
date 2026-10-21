# SCR-1 — Ricalcolo delle proposte dopo l'apertura

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.service.ts`
- Esempio: `apps/api/src/scrutiny/scrutiny.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/scrutiny`, poi `pnpm check`
- Fatto quando: un test e2e prova che un voto aggiunto dopo l'apertura cambia la proposta solo con
  un ricalcolo esplicito, e mai dopo la chiusura
