# PROT-5 — Registro di emergenza

- Priorità: P1
- Area: Delibere
- Livello: difficile
- Chi: Claude (8/11)
- File: `apps/api/src/protocol/protocol.service.ts`, `packages/domain/src/protocol.ts`
- Esempio: `apps/api/src/protocol/protocol.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/protocol/prot-5.e2e.test.ts` (`// TASK PROT-5`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/protocol/protocol.e2e.test.ts` (`protocol_access_required`, `protocol_register_required`, `protocol_cancel_required`)

La regola (DPR 445/2000, art. 63) va in `docs/decisions.md`; i dettagli incerti (formato del numero di emergenza) diventano parametri con una voce «Da verificare».

**Serve una migrazione (2026-10-21).** Il registro di emergenza ha la sua numerazione e il collegamento con il numero ordinario: servono una tabella o colonne nuove su `protocol_entries`. Per questo il livello è salito a `difficile`.

Fatto il 8/11: tabelle `protocol_emergency_registers` e `protocol_emergency_entries`, `protocol_entries.emergency_entry_id`; `/protocol/emergency-registers` (apri, registra, chiudi e riporta in ordine nel protocollo ordinario); prefisso, numerazione (anno o registro) e chi autorizza sono scelte della scuola (`POST school/emergency-protocol-settings`, blocco in «Parametri»); blocco «Registro di emergenza» in `/segreteria/protocollo`. Migrazione da generare: vedi il commit.
