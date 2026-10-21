# PROT-1 — Registro giornaliero inviato in conservazione

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: il driver finto in `apps/api/src/payment-gateway/fake.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/protocol/prot-1.e2e.test.ts` (`// TASK PROT-1`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/protocol/protocol.e2e.test.ts` (`protocol_access_required`, `protocol_register_required`, `protocol_cancel_required`)
