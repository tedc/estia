# PROT-1 — Registro giornaliero inviato in conservazione

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: il driver finto in `apps/api/src/payment-gateway/fake.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: un'interfaccia verso il conservatore con driver finto e un test e2e che prova
  l'invio del registro del giorno prima, una volta, con l'esito registrato
