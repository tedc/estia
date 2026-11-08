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

Fatto il 8/11: `POST/GET protocol/preservations` (+ `retry`, `due`), tabella `protocol_preservations`, conservatore dietro `PreservationGateway` con il solo driver finto (`PRESERVATION_DRIVER`), versamento a mano con `packageId` e l'impronta `sha256` del file versato (il registro intero o quello oscurato che legge chi registra); un invio riuscito non cambia più (trigger nella migrazione 0234, `delivery_in_progress` mentre il conservatore risponde); la scuola sceglie modo, giorni vuoti, scadenza e sabato lavorativo (`GET/POST /school/preservation-settings`), e la scadenza salta le chiusure del calendario. Migrazioni 0233-0234. Il conservatore vero resta all'umano; l'invio automatico è [PROT-9](PROT-9.md).
