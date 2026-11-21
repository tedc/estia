# SEC-23 — Avviso per email quando cambia il secondo fattore

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: media
- Chi: —
- File: gli hook di Better Auth in `apps/api/src/auth/auth.ts` (`after`, `databaseHooks`), gli avvisi
  sull'account `queueAccountMail` in `apps/api/src/people/people.service.ts`, i tipi di notifica
  `packages/domain/src/vocabulary.ts`, `packages/contracts/src/notifications.ts`,
  `packages/domain/src/notifications.ts`, `apps/web/src/lib/format.ts`, il testo della mail nel worker
  `apps/api/src/worker/deliver.ts`
- Esempio: l'avviso `account_notice` (SEC-2), per email, subito, mai una preferenza
- Controllo: e2e dell'API in `apps/api/src/auth/second-factor.e2e.test.ts` (attivare, spegnere, rifare i
  codici e usare un codice di riserva mettono una riga `email` nell'outbox di ogni scuola della persona),
  i conteggi dei tipi in `packages/domain/src/notifications.test.ts` e
  `apps/api/src/notifications/school-notification-defaults.e2e.test.ts` (+2 righe), poi `pnpm check`

Dall'integrazione dei gruppi di sicurezza del 20-21/11 (SEC-4, «Resta aperto»). Chi ruba la password nei
tre giorni dopo l'invito può collegare il suo telefono prima della persona: oggi lo dice solo
`audit_log` (`second_factor.enable`). Anche spegnere il fattore o rifare i codici di riserva non arriva
alla persona.

Fatto quando:

1. Un tipo di notifica nuovo in fondo all'elenco (`second_factor_change`, migrazione additiva
   `ALTER TYPE … ADD VALUE` da sola), per email e subito, senza preferenza che lo spenga.
2. Attivazione, spegnimento, nuovi codici di riserva e uso di un codice di riserva lo accodano, una
   volta per scuola della persona; il testo dice cosa è successo, quando, e di chiamare la segreteria
   se non è stata la persona. Mai il codice, la chiave o l'indirizzo.
3. `docs/auth.md` › Secondo fattore lo dice.
