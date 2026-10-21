# PROT-3 — PEC in entrata e in uscita

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: l'interfaccia `apps/api/src/storage/storage.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: interfaccia PEC con driver finto e un test e2e che prova un messaggio in entrata
  protocollato con l'impronta
