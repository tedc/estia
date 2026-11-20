# DOC-15 — Un modulo compilabile da un collegamento, per chi non ha un account

- Priorità: P2
- Area: Documenti › Accesso esterno
- Livello: difficile
- Chi: —
- File: il modulo pubblico delle messe a disposizione in `apps/api/src/staff-hiring/mad-public.service.ts`, le
  rotte pubbliche dell'albo in `apps/api/src/albo/public.controller.ts`, gli allegati in
  `apps/api/src/storage/storage.ts` e l'antivirus in `apps/api/src/storage/virus-scanner.ts` (usato anche dal
  modulo delle messe a disposizione)
- Esempio: la domanda di messa a disposizione compilata da chi non ha account (MAD)
- Controllo: e2e dell'API (collegamento valido, scaduto, revocato; limite di invii; file con antivirus; ogni
  apertura in `audit_log`), poi `pnpm check`

Deciso dall'umano il 20/11: ridurre all'osso i documenti fatti fuori. Alcuni li compila chi non ha un account
nel registro: un esperto esterno, un'agenzia di viaggi che manda il preventivo, un ente.

Fatto quando:

1. **Collegamento a un modulo** (un modello di DOC-1 con questa opzione accesa), con un codice casuale,
   una scadenza e un numero massimo di invii scelti da chi lo crea. Si revoca quando si vuole.
2. **Solo i campi del modello**, nessun dato del registro mostrato a chi apre il collegamento.
3. **Quello che arriva è una proposta**: entra in segreteria come documento ricevuto, protocollato se il modello
   lo chiede (DOC-5); una persona lo accetta o lo respinge con motivo.
4. **Sicurezza**: limite di richieste, file controllati dall'antivirus, nessuna enumerazione dei codici,
   informativa privacy della scuola in testa al modulo.
5. Solo se serve davvero: la scuola lo accende per modello (valore iniziale: spento).
