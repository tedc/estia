# Messa in produzione

Due immagini, costruite dalla radice del repository, entrambe con l'utente `node` (uid 1000, non
root), codice in sola lettura e un `HEALTHCHECK`:

| Immagine       | Dockerfile              | Che cosa contiene                                                  | Porta |
|----------------|-------------------------|--------------------------------------------------------------------|-------|
| `registro-api` | `docker/api/Dockerfile` | API (predefinito), worker delle notifiche, migrazioni              | 3001  |
| `registro-web` | `docker/web/Dockerfile` | webapp, server `standalone` di Next.js (`apps/web/next.config.ts`) | 3000  |

`pnpm docker:check` (dentro `pnpm check`, `scripts/check-dockerfiles.mjs`) controlla i Dockerfile
senza Docker: immagini di base con un tag fisso, ultimo stadio non root con `HEALTHCHECK`, versioni
di pnpm e Node uguali a `package.json`, ogni `package.json` del workspace copiato (altrimenti il
lockfile congelato non torna), `.dockerignore` con `.env` e `node_modules`. Quando aggiungi un
pacchetto in `apps/` o `packages/`, aggiungi il suo `package.json` ai due Dockerfile.

## Costruire le immagini

```sh
docker build -f docker/api/Dockerfile --build-arg APP_VERSION=1.2.0 -t registro-api:1.2.0 .
docker build -f docker/web/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://api.registro.example.it -t registro-web:1.2.0 .
```

- `NEXT_PUBLIC_API_URL` è l'indirizzo pubblico dell'API **visto dal browser**: Next.js lo scrive nel
  pacchetto JavaScript durante la costruzione, quindi serve un'immagine web per ogni indirizzo
  dell'API (un ambiente = un'immagine).
- `APP_VERSION` è la versione che `GET /health` restituisce, solo con `HEALTH_DETAILS=true` (in
  produzione `/health` risponde soltanto `{ "status": … }`, SEC-17).
- Nulla di `.env`, `storage/`, `docs/`, `tools/` o `.git` entra nelle immagini (`.dockerignore`).

## Avviare i processi

Tutti con le variabili di `apps/api/src/config.ts` (validate all'avvio: un errore le elenca tutte).
In produzione `NODE_ENV=production` è già impostato nelle immagini.

| Processo   | Comando                                                              | Variabili essenziali                                                               |
|------------|----------------------------------------------------------------------|------------------------------------------------------------------------------------|
| migrazioni | `docker run --rm registro-api node /app/packages/db/dist/migrate.js` | `MIGRATION_DATABASE_URL` (proprietario)                                            |
| API        | `docker run -p 3001:3001 registro-api`                               | `DATABASE_URL`, `AUTH_DATABASE_URL`, `AUTH_SECRET`, `PUBLIC_API_URL`, `WEB_ORIGIN`, `VIRUS_SCANNER`, `CLAMD_HOST` |
| worker     | `docker run registro-api node dist/worker.js`                        | come l'API; `NOTIFY_TRANSPORT=email` e `SMTP_*`                                    |
| web        | `docker run -p 3000:3000 registro-web`                               | nessuna (l'indirizzo dell'API è nell'immagine)                                     |

- Ordine di rilascio: **prima le migrazioni** (escono con codice 0), poi API e worker, poi web.
- Il worker gira in quante copie servono: le righe sono bloccate, nulla parte due volte.
- Dietro un proxy inverso (Coolify, Traefik, Caddy, nginx) metti `TRUST_PROXY=1` (un proxy davanti)
  o gli indirizzi e le reti del proxy (`TRUST_PROXY=10.0.0.5,172.18.0.0/16`); il TLS lo fa il proxy.
  L'API legge il client dall'ultima voce di `X-Forwarded-For` aggiunta da un proxy fidato, mai da
  quella più a sinistra, che scrive il client (SEC-3). `true` vale `1` (prima si fidava di ogni
  voce). Con nginx passa l'indirizzo che vede, non quello che arriva:

  ```nginx
  proxy_set_header X-Forwarded-For $remote_addr;   # non $proxy_add_x_forwarded_for
  proxy_set_header X-Forwarded-Proto $scheme;
  ```
- **HSTS lo mette il proxy** su API e web (`Strict-Transport-Security: max-age=63072000;
  includeSubDomains`); la webapp lo manda anche da sé in produzione. Le altre intestazioni di
  sicurezza (CSP con nonce, `frame-ancestors 'none'`, `X-Frame-Options`, `nosniff`,
  `Referrer-Policy`, `Permissions-Policy`) le mandano l'API (`apps/api/src/common/security-headers.ts`)
  e la webapp (`apps/web/src/proxy.ts`): il proxy non deve toglierle né sostituirle (SEC-13).
- Ogni pagina della webapp si genera alla richiesta (serve il nonce della CSP): niente cache delle
  pagine HTML nel proxy; i file di `/_next/static` si possono tenere in cache.
- Allegati: in produzione `STORAGE_DRIVER=s3` con un bucket in UE. Con `local` l'unica cartella
  scrivibile dell'immagine è `/app/apps/api/storage`: montaci un volume, altrimenti i file si
  perdono a ogni aggiornamento. La chiave S3 di API e worker deve poter fare `PutObject`,
  `GetObject`, `DeleteObject` e `ListBucket` (con prefisso): il worker cancella i curricula delle
  MAD cancellate e, una volta al giorno, quelli rimasti senza offerta (SEC-12, FUP-45).
- Antivirus: `VIRUS_SCANNER=clamd`, `CLAMD_HOST` e `CLAMD_PORT` verso il container ufficiale di
  ClamAV (`clamav/clamav:1.4`), che aggiorna le firme da solo con freshclam (`docs/decisions.md`).
- Pagamenti: in produzione resta `PAYMENTS_DRIVER=none` finché non c'è un partner pagoPA vero.
- `AUTH_SECRET` cifra anche i segreti delle app di autenticazione e i codici di riserva
  (`auth_two_factors`, SEC-4): cambiarlo li rende illeggibili, e il personale deve attivare di
  nuovo il secondo fattore. Va ruotato solo con un piano.
- **Rilascio di SEC-1, SEC-2 e SEC-4** (migrazioni `0290`-`0291`), da annunciare alle scuole prima:
  - le password scelte da un amministratore smettono di funzionare: dopo il rilascio ogni scuola
    preme «Invita chi non ha la password» in «Personale e famiglie» (`POST /members/invitations`),
    e il worker deve avere `NOTIFY_TRANSPORT=email` per mandare gli inviti;
  - presidenza e uffici devono attivare il secondo fattore da «Sicurezza» (o entrare con SPID o
    CIE); fino ad allora agiscono solo con gli altri loro ruoli. La scuola può cambiare i ruoli in
    «Parametri»;
  - SPID e CIE si legano solo per codice fiscale: le persone registrate senza codice fiscale non
    entrano con SPID finché la segreteria non lo registra (`POST /members/:userId/tax-code`),
    salvo chi era già collegato prima, che lo salva al primo accesso.

### Variabili controllate in produzione (SEC-17)

Con `NODE_ENV=production` l'API non parte, e dice tutti i motivi insieme, se una di queste è
sbagliata (`apps/api/src/config.ts` › `productionChecks`).

| Variabile                   | In produzione                                                                                                   |
|-----------------------------|-----------------------------------------------------------------------------------------------------------------|
| `PUBLIC_API_URL`            | obbligatoria, `https://`                                                                                        |
| `WEB_ORIGIN`                | obbligatoria, `https://` (senza, il cookie di sessione perde `Secure`)                                         |
| `AUTH_SECRET`               | almeno 32 caratteri, mai quello di `.env.example` o dei test: `openssl rand -base64 36`                        |
| `VIRUS_SCANNER`             | `clamd` (obbligatoria); `none` solo con `VIRUS_SCANNER_WAIVED=true`, una rinuncia scritta della scuola         |
| `CLAMD_HOST`, `CLAMD_PORT`  | l'indirizzo di ClamAV (`clamav`, `3310` nel compose)                                                            |
| `PEC_DRIVER`                | `none` (predefinito: `/protocol/pec/*` risponde 503 `pec_unavailable`); `fake` rifiutato                       |
| `PAYMENTS_DRIVER`           | `none` (predefinito); `fake` rifiutato                                                                          |
| `PRESERVATION_DRIVER`       | `none` (predefinito); `fake` rifiutato                                                                          |
| `S3_ENDPOINT`               | se c'è, `https://`                                                                                              |
| `TRUST_PROXY`               | `1`, un numero di passaggi o gli indirizzi del proxy (sopra)                                                    |
| `SIGN_IN_RATE_LIMIT`        | accessi al minuto per indirizzo (30); il contatore per account fa il resto                                     |
| `SESSION_MAX_HOURS`         | durata massima di una sessione dall'accesso (12), usata o no; l'inattività la sceglie la scuola                |
| `HEALTH_DETAILS`            | `false` (predefinito): `/health` dice solo lo stato; `true` anche versione e database                          |
| `DOCS_PUBLIC`               | `true` (predefinito): `/docs` e `/docs-json` pubblici; `false` li chiude (404)                                 |

In produzione Better Auth mette sempre `Secure` al cookie (`useSecureCookies`) e SPID e CIE
partono solo se la discovery del proxy dà `issuer` e `jwks_uri` (`requireIdTokenVerification`):
l'ID token si verifica con le chiavi del provider, mai letto sulla fiducia.

## Nostro servizio

- Coolify su server in UE; Postgres gestito con backup cifrati e ripristino provato. In Coolify:
  un'applicazione «Dockerfile» per ciascuna immagine (radice del repository come contesto), il
  comando delle migrazioni come comando prima del rilascio, il worker come seconda applicazione
  sulla stessa immagine dell'API con il comando `node dist/worker.js`.
- Tre URL di database: `MIGRATION_DATABASE_URL` (proprietario, solo per le migrazioni, eseguite
  dalla pipeline di rilascio), `DATABASE_URL` (ruolo `registro_app`, dati delle scuole) e
  `AUTH_DATABASE_URL` (ruolo `registro_auth`, solo login).
- Il proprietario dello schema deve avere `BYPASSRLS` (o essere superuser): le tabelle hanno
  `FORCE ROW LEVEL SECURITY` e la funzione `registro_memberships_of` gira con i suoi permessi.
- `AUTH_SECRET` diverso per ogni ambiente, almeno 32 caratteri casuali, in un gestore di segreti.
  Firma anche l'hash delle email dei tentativi di accesso in `access_log` (SEC-11): cambiarlo non
  rompe nulla, ma le righe nuove non si legano più a quelle vecchie della stessa email.
- `TRUST_PROXY` decide anche l'indirizzo scritto in `access_log`: dietro un proxy va a `true`,
  altrimenti ogni accesso ha l'indirizzo del proxy.
- La migrazione degli indici di `audit_log` (SEC-11, `sec_11_access_log`) costruisce tre indici
  su una tabella che cresce a ogni azione: con un `audit_log` grande blocca le scritture finché
  non finisce. Su un'installazione con molti dati si fa in un momento senza lezioni, oppure si
  creano prima a mano, con lo stesso nome, `CREATE INDEX CONCURRENTLY` degli indici
  `audit_log_school_target_idx`, `audit_log_school_student_idx` e `audit_log_school_actor_idx`
  (SQL in `packages/db/drizzle/0297_sec_11_access_log.sql`): la migrazione usa `IF NOT EXISTS`.
- Le migrazioni si applicano **prima** di avviare la nuova versione e sono solo additive, quindi
  la versione precedente continua a funzionare durante il rilascio.

## Installazione in proprio (scuole)

Stesse immagini, con `docker/compose.production.yml`: Postgres, migrazioni, API, worker, web e
ClamAV, su un solo server. Non è il `docker-compose.yml` della radice, che serve solo allo sviluppo.

```sh
cp docker/production.env.example .env.production   # poi metti valori veri in ogni riga
docker compose -f docker/compose.production.yml --env-file .env.production up -d --build
```

- Al primo avvio Postgres crea i ruoli `registro_app` e `registro_auth` con le password di
  `.env.production` (`docker/postgres-init-production/01-roles.sh`, gemello di
  `docker/postgres-init/01-roles.sql`, che ha password di sviluppo e non va usato qui).
- API e web ascoltano solo su `127.0.0.1` (porte 3001 e 3000): davanti serve un proxy inverso con
  TLS che li pubblichi agli indirizzi di `PUBLIC_API_URL` e `WEB_ORIGIN`.
- Aggiornare: `git pull`, poi lo stesso comando `up -d --build`; le migrazioni girano prima
  dell'API a ogni avvio e quelle già applicate si saltano.
- Backup: il volume `postgres-data` (meglio `pg_dump` ogni notte, cifrato, fuori dal server) e,
  con `STORAGE_DRIVER=local`, il volume `attachments`.
