# PROT-3 — PEC in entrata e in uscita

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: l'interfaccia `apps/api/src/storage/storage.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/protocol/prot-3.e2e.test.ts` (`// TASK PROT-3`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/protocol/protocol.e2e.test.ts` (`protocol_access_required`, `protocol_register_required`) e le registrazioni riservate dello stesso file
