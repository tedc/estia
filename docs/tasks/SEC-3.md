# SEC-3 — Limiti ai tentativi di accesso e fiducia nel proxy

- Priorità: P1
- Area: Sicurezza › Accesso
- Livello: difficile
- Chi: —
- File: la configurazione di Better Auth `apps/api/src/auth/auth.ts` (righe 54-117, nessun `rateLimit` né
  `advanced.ipAddress`), il ponte delle richieste `apps/api/src/auth/routes.ts` (righe 48-65), il limitatore
  pubblico `apps/api/src/common/rate-limit.ts` e `apps/api/src/main.ts` (righe 29 e 42), `TRUST_PROXY` in
  `apps/api/src/config.ts` e `docker/compose.production.yml`, `docs/deploy.md`
- Esempio: i test `apps/api/src/common/rate-limit.test.ts` e `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: test unitari del limitatore (IPv6 nello stesso /64 conta una volta; un `X-Forwarded-For`
  falsificato a sinistra non cambia la chiave) ed e2e (dopo N password sbagliate per la stessa email, da
  indirizzi diversi, l'accesso aspetta), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, M1, B9, B10).
Oggi c'è solo il limite implicito di Better Auth: per indirizzo, in memoria del processo, attivo solo
in produzione. La chiave viene dall'`X-Forwarded-For` che manda il client, perché il ponte inoltra
tutte le intestazioni: cambiandola il limite non scatta; con più voci si finisce in un secchio comune
che chiunque può esaurire. Nessun contatore per account. Con `TRUST_PROXY=true` anche il limitatore
pubblico (albo, MAD, `/oauth/token`) si fida della voce più a sinistra; il problema c'è dietro un proxy
che aggiunge l'intestazione (nginx con `$proxy_add_x_forwarded_for`), non dietro Traefik o Caddy con le
impostazioni predefinite. Gli IPv6 contano per indirizzo intero.

Fatto quando:

1. `rateLimit` di Better Auth è esplicito, con memoria condivisa (database o secondaria) e regole per
   `/sign-in/email` e `/request-password-reset`, abbastanza larghe per una scuola dietro un solo NAT.
2. Better Auth riceve l'indirizzo che vede Fastify: il ponte sovrascrive l'intestazione con
   `request.ip`, o `advanced.ipAddress` ha gli stessi proxy fidati.
3. `TRUST_PROXY` accetta un numero di passaggi o un elenco di indirizzi/CIDR, valore iniziale 1.
4. Un contatore per account con attesa crescente (soglia e attesa come parametri della scuola), uguale da
   qualsiasi indirizzo, e un avviso alla persona e alla segreteria.
5. Il limitatore pubblico normalizza gli indirizzi (IPv4 mappati, IPv6 al /64).
6. `docs/deploy.md` ha l'esempio nginx con `$remote_addr`.

## Stato (20/11, gruppo «session»)

Fatti tutti e sei i punti:

1. `rateLimit` esplicito, acceso ovunque, finestre in `auth_rate_limits`
   (`apps/api/src/auth/rate-limit-storage.ts`); regole per `/sign-in/email`, `/sign-in/social`
   (`SIGN_IN_RATE_LIMIT`, 30 al minuto, anche per la scelta della password dal link) e richiesta
   di reset (20 ogni 15 minuti).
2. Il ponte toglie le intestazioni d'indirizzo del client e scrive `x-forwarded-for: request.ip`.
3. `TRUST_PROXY` = `false`, numero di passaggi o elenco di indirizzi/CIDR; `true` vale `1`; il compose
   di produzione usa `1`. In sviluppo resta `false` (nessun proxy davanti).
4. Contatore per account (`apps/api/src/auth/lockout.ts`, `auth_sign_in_failures`): soglia, attesa e
   ruoli da avvisare in `POST school/session-settings`; notifica `sign_in_lockout` alla persona e ai ruoli.
   Dalla revisione il ponte riconosce l'accesso con password sul percorso normalizzato
   (`authPath`): prima `/api/auth/./sign-in/email` arrivava a Better Auth senza passare dal
   contatore. E il tentativo si conta prima di provare la password, sotto il blocco della riga
   (`SignInLockout.begin`/`finish`): prima dodici tentativi mandati insieme passavano tutti.
5. Limitatore pubblico: `clientKey()` (IPv4 mappati, IPv6 al /64); conta la rotta trovata da
   Fastify, così `/%70ublic/…` non sfugge (revisione).
6. `docs/deploy.md` con l'esempio nginx.

Test: `apps/api/src/common/rate-limit.test.ts`, `apps/api/src/auth/routes.test.ts`,
`apps/api/src/auth/sign-in-limits.e2e.test.ts`, `packages/domain/src/sessions.test.ts`.
Resta all'umano: provare il limite dietro il proxy vero di produzione con `TRUST_PROXY=1`.
