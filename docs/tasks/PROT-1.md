# PROT-1 — Registro giornaliero inviato in conservazione

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: —
- File: `apps/api/src/protocol/protocol.service.ts`
- Esempio: il driver finto in `apps/api/src/payment-gateway/fake.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/protocol/prot-1.e2e.test.ts` (`// TASK PROT-1`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/protocol/protocol.e2e.test.ts` (`protocol_access_required`, `protocol_register_required`, `protocol_cancel_required`)

**Serve una migrazione (2026-10-21).** L'invio in conservazione del registro giornaliero (una volta per giorno, con l'esito) va registrato: serve una tabella nuova (per esempio `protocol_daily_deliveries`). Per questo il livello è salito a `difficile`.

Fatto il 8/11: `POST/GET protocol/preservations` (+ `retry`, `due`), tabella `protocol_preservations`, conservatore dietro `PreservationGateway` con il solo driver finto (`PRESERVATION_DRIVER`), versamento a mano con `packageId`; la scuola sceglie modo, giorni vuoti e scadenza (`GET/POST /school/preservation-settings`). Il conservatore vero resta all'umano.
