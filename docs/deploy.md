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
- `APP_VERSION` è la versione che `GET /health` restituisce.
- Nulla di `.env`, `storage/`, `docs/`, `tools/` o `.git` entra nelle immagini (`.dockerignore`).

## Avviare i processi

Tutti con le variabili di `apps/api/src/config.ts` (validate all'avvio: un errore le elenca tutte).
In produzione `NODE_ENV=production` è già impostato nelle immagini.

| Processo   | Comando                                                              | Variabili essenziali                                                               |
|------------|----------------------------------------------------------------------|------------------------------------------------------------------------------------|
| migrazioni | `docker run --rm registro-api node /app/packages/db/dist/migrate.js` | `MIGRATION_DATABASE_URL` (proprietario)                                            |
| API        | `docker run -p 3001:3001 registro-api`                               | `DATABASE_URL`, `AUTH_DATABASE_URL`, `AUTH_SECRET`, `PUBLIC_API_URL`, `WEB_ORIGIN` |
| worker     | `docker run registro-api node dist/worker.js`                        | come l'API; `NOTIFY_TRANSPORT=email` e `SMTP_*`                                    |
| web        | `docker run -p 3000:3000 registro-web`                               | nessuna (l'indirizzo dell'API è nell'immagine)                                     |

- Ordine di rilascio: **prima le migrazioni** (escono con codice 0), poi API e worker, poi web.
- Il worker gira in quante copie servono: le righe sono bloccate, nulla parte due volte.
- Dietro un proxy inverso (Coolify, Traefik, Caddy) metti `TRUST_PROXY=true`; il TLS lo fa il proxy.
- Allegati: in produzione `STORAGE_DRIVER=s3` con un bucket in UE. Con `local` l'unica cartella
  scrivibile dell'immagine è `/app/apps/api/storage`: montaci un volume, altrimenti i file si
  perdono a ogni aggiornamento.
- Antivirus: `VIRUS_SCANNER=clamd`, `CLAMD_HOST` e `CLAMD_PORT` verso il container ufficiale di
  ClamAV (`clamav/clamav:1.4`), che aggiorna le firme da solo con freshclam (`docs/decisions.md`).
- Pagamenti: in produzione resta `PAYMENTS_DRIVER=none` finché non c'è un partner pagoPA vero.
- `AUTH_SECRET` cifra anche i segreti delle app di autenticazione e i codici di riserva
  (`auth_two_factors`, SEC-4): cambiarlo li rende illeggibili, e il personale deve attivare di
  nuovo il secondo fattore. Va ruotato solo con un piano.
- **Rilascio di SEC-1, SEC-2 e SEC-4** (migrazioni `0289`-`0290`, numeri da confermare
  all'integrazione), da annunciare alle scuole prima:
  - le password scelte da un amministratore smettono di funzionare: dopo il rilascio ogni scuola
    preme «Invita chi non ha la password» in «Personale e famiglie» (`POST /members/invitations`),
    e il worker deve avere `NOTIFY_TRANSPORT=email` per mandare gli inviti;
  - presidenza e uffici devono attivare il secondo fattore da «Sicurezza» (o entrare con SPID o
    CIE); fino ad allora agiscono solo con gli altri loro ruoli. La scuola può cambiare i ruoli in
    «Parametri»;
  - SPID e CIE si legano solo per codice fiscale: le persone registrate senza codice fiscale non
    entrano con SPID finché la segreteria non lo registra (`POST /members/:userId/tax-code`),
    salvo chi era già collegato prima, che lo salva al primo accesso.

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
