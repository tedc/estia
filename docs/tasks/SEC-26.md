# SEC-26 — Limite per account sui codici del secondo fattore

- Priorità: P2
- Area: Sicurezza › Accesso
- Livello: media
- Chi: —
- File: il contatore per account `apps/api/src/auth/lockout.ts`, il ponte `apps/api/src/auth/routes.ts`
  (`registerAuthRoutes`), i limiti di Better Auth in `apps/api/src/auth/auth.ts` (`rateLimit.customRules`)
- Esempio: il blocco dopo le password sbagliate (SEC-3, `SignInLockout.begin`/`finish`)
- Controllo: e2e dell'API in `apps/api/src/auth/sign-in-limits.e2e.test.ts` (dopo la soglia della scuola
  `verify-totp` e `verify-backup-code` rispondono `429 sign_in_locked` da qualsiasi indirizzo, anche
  inviati insieme), poi `pnpm check`

Dall'integrazione dei gruppi di sicurezza del 20-21/11. I codici dopo la password
(`/api/auth/two-factor/verify-totp`, `verify-backup-code`) hanno solo il limite per indirizzo
(`SIGN_IN_RATE_LIMIT` al minuto, al posto dei 3 ogni 10 secondi del plugin, che avrebbero fermato una
segreteria dietro un solo indirizzo). Chi ha la password e prova i codici da molti indirizzi non ha un
limite per account.

Fatto quando:

1. Il contatore per account conta anche i codici sbagliati, con la stessa soglia e la stessa attesa
   scelte dalla scuola, contato prima di provare il codice.
2. La notifica `sign_in_lockout` arriva come per la password.
3. `docs/auth.md` › Limiti ai tentativi lo dice.
