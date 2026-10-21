# PROT-2 — Segnatura di protocollo

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `packages/domain/src/protocol.ts`, `apps/api/src/protocol/protocol.service.ts`
- Esempio: `packages/domain/src/protocol.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/protocol/prot-2.e2e.test.ts` (`// TASK PROT-2`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/protocol/protocol.e2e.test.ts` (`protocol_access_required`, `protocol_register_required`, `protocol_cancel_required`); i codici IPA/AOO li imposta solo la presidenza (`role_required`)
