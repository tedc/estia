# PROT-9 — Invio automatico del registro giornaliero in conservazione

- Priorità: P2
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/worker.ts`, `apps/api/src/protocol/preservation.service.ts`
- Esempio: i lavori periodici già nel worker (riepilogo delle notifiche, promemoria dei colloqui)
- Controllo: `pnpm --filter @registro/api exec vitest run src/protocol`, poi `pnpm check`
- Fatto quando: per le scuole con `preservation-settings.mode = service` il worker invia da solo, il
  giorno dopo, i registri giornalieri ancora da inviare (`GET protocol/preservations/due`), una volta
  per giorno, con `audit_log` come attore di sistema; un invio rifiutato resta `failed` e lo rimanda
  la segreteria; un test e2e copre l'invio automatico e il rifiuto

Oggi (PROT-1) la segreteria preme «Invia» nel blocco «Conservazione» del Protocollo. L'ora
dell'invio è una scelta della scuola (un campo nuovo di `preservation-settings`, con un valore
iniziale). Nessuna migrazione serve oltre a quella colonna. Non chiamare il conservatore dentro una
transazione: usa `PreservationService.send` così com'è.
