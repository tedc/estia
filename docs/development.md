# Sviluppo

## Requisiti

| Strumento      | Versione | Note                                                       |
|----------------|----------|------------------------------------------------------------|
| Node.js        | 22+      | `.nvmrc`; serve `process.loadEnvFile` e `require(esm)`     |
| pnpm           | 11       | fissato in `package.json` › `packageManager`               |
| Docker Desktop | recente  | per Postgres di sviluppo (`docker-compose.yml`)            |

## Primo avvio

```sh
git submodule update --init                  # strumenti in tools/ (o: git clone --recurse-submodules)
pnpm install
cp .env.example .env
docker compose up -d                         # Postgres 18 sulla porta 5433
pnpm build                                   # i pacchetti si usano compilati
pnpm --filter @registro/db db:migrate        # crea tabelle e policy RLS
pnpm --filter @registro/api seed:dev         # una scuola e un docente con password
pnpm dev                                     # api su :3001, web su :3000
```

`seed:dev` stampa l'id della scuola e le credenziali del docente. Per provare:
`POST /api/auth/sign-in/email`, poi `GET /me` e `GET /me/school` con l'header `X-School-Id`.

- Webapp: <http://localhost:3000> (mostra lo stato dell'API).
- API: <http://localhost:3001/health>, documentazione OpenAPI su <http://localhost:3001/docs>.

La porta è **5433**, non 5432, per non scontrarsi con altri Postgres locali (per esempio un
Supabase di un altro progetto). Al primo avvio Postgres esegue `docker/postgres-init/01-roles.sql`:
crea i ruoli `registro_app` e `registro_auth` e il database `registro_test`. Se cambi quel file, ricrea il volume:
`docker compose down -v && docker compose up -d` (**cancella i dati di sviluppo**).

## Strumenti collegati (`tools/`)

Sottomoduli git, fissati a un commit: progetti a sé che la scuola usa anche da soli e da cui il
registro prende idee e regole. Si leggono, non si modificano da qui (si lavora nel loro repository).
Per vedere le novità: `git submodule update --remote tools/<nome>`, poi `git diff --submodule=log`;
se le novità servono al registro diventano schede, poi si committa il sottomodulo aggiornato.

| Cartella          | Progetto                                  | Repository                           |
|-------------------|-------------------------------------------|--------------------------------------|
| `tools/verifiche` | strumento per comporre verifiche e giochi | test-composer-tool di tedc su GitHub |

Lo strumento delle supplenze della referente (`teachers-table`) entrerà quando avrà il suo
repository su GitHub; fino ad allora si segue dalla copia locale (`memory/current-task.md`).

## Comandi

| Comando                                   | Cosa fa                                                           |
|-------------------------------------------|-------------------------------------------------------------------|
| `pnpm check`                              | lint, typecheck, test, livelli, documenti, Dockerfile, publiccode |
| `pnpm test`                               | tutti i test (quelli RLS richiedono Postgres attivo)              |
| `pnpm typecheck`                          | TypeScript su tutti i pacchetti                                   |
| `pnpm lint` / `pnpm format`               | Biome: controlla / formatta                                       |
| `pnpm layers`                             | verifica i livelli tra pacchetti                                  |
| `pnpm docs:check`                         | verifica che i percorsi citati nei `.md` esistano                 |
| `pnpm site:build`                         | genera il minisito con Jekyll; Ruby/Bundler o Docker (`docs/site.md`) |
| `pnpm site:check`                         | genera e controlla pagine, link e asset del minisito (`docs/site.md`) |
| `pnpm docker:check`                       | controlla i Dockerfile di produzione, senza Docker                |
| `pnpm publiccode:check`                   | controlli locali di `publiccode.yml` (`docs/releasing.md`)        |
| `pnpm special-reads:check`                | ogni lettura di dati particolari lascia una riga in `audit_log`   |
| `pnpm --filter @registro/db db:generate`  | genera la migrazione dallo schema Drizzle                         |
| `pnpm --filter @registro/db db:migrate`   | applica le migrazioni (come proprietario dello schema)            |
| `pnpm --filter @registro/client generate` | rigenera il client TypeScript dall'OpenAPI, senza database        |

Per lanciare i test di un solo pacchetto: `pnpm --filter @registro/domain test`, oppure dentro
il pacchetto `pnpm exec vitest run src/grades.test.ts`.

## Variabili d'ambiente

| Variabile                     | Usata da     | Note                                               |
|-------------------------------|--------------|----------------------------------------------------|
| `DATABASE_URL`                | api          | ruolo `registro_app`: la RLS si applica            |
| `AUTH_DATABASE_URL`           | api          | ruolo `registro_auth`: solo login                  |
| `AUTH_SECRET`                 | api          | firma dei cookie di sessione, almeno 32 caratteri  |
| `PUBLIC_API_URL`, `WEB_ORIGIN`| api          | indirizzo dell'API e origine ammessa della webapp  |
| `SPID_OIDC_*`, `CIE_OIDC_*`   | api          | facoltative: provider tramite iam-proxy-italia     |
| `MIGRATION_DATABASE_URL`      | db:migrate   | ruolo `registro` (proprietario)                    |
| `TEST_DATABASE_URL`           | test db      | deve contenere `test` ed essere locale             |
| `TEST_AUTH_DATABASE_URL`      | test         | idem, ruolo `registro_auth`                        |
| `TEST_MIGRATION_DATABASE_URL` | test db      | idem, ruolo proprietario                           |
| `PORT`                        | api          | default 3001                                       |
| `APP_VERSION`                 | api          | mostrata da `/health`                              |
| `API_URL`                     | web          | default `http://localhost:3001`                    |
| `STORAGE_DRIVER`              | api          | `local` (default) o `s3` per gli allegati          |
| `STORAGE_LOCAL_DIR`           | api          | cartella degli allegati con `local` (default «storage») |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | api | tutte obbligatorie con `s3` |
| `ATTACHMENT_MAX_BYTES`        | api          | dimensione massima di un allegato (10 MiB, max 50) |
| `NEXT_PUBLIC_API_URL`         | web          | API letta dal browser, default `localhost:3001`    |
| `E2E_API_PORT`, `E2E_WEB_PORT`| test e2e     | default 3101 e 3100                                |

`.env` sta nella radice ed è ignorato da git. I test di `packages/db` lo leggono da soli
(`packages/db/vitest.config.mts`); turbo lascia passare solo le variabili dichiarate in
`turbo.json` › `passThroughEnv`.

## Test

- **Unitari** (vitest) accanto al codice: `*.test.ts`. Il dominio si testa senza database.
- **RLS** (`packages/db/src/rls.test.ts`) contro il Postgres di Docker. Senza le variabili
  `TEST_*` la suite viene **saltata** e vitest lo dice: in CI le variabili ci sono sempre.
- **API**: vitest con SWC (`apps/api/vitest.config.mts`), perché esbuild non emette i metadati dei
  decorator che servono alla dependency injection di Nest.

Regole complete: `docs/rules/testing.md`.

## Webapp con dati di prova

`seed:dev` crea una scuola minima. Per provare tutte le schermate serve una scuola piena:

```sh
pnpm --filter @registro/db db:migrate            # il database di sviluppo deve essere aggiornato
pnpm --filter @registro/api build
PORT=3101 PUBLIC_API_URL=http://localhost:3101 WEB_ORIGIN=http://localhost:3100 \
  node --env-file=.env apps/api/dist/main.js     # API su :3101
NEXT_PUBLIC_API_URL=http://localhost:3101 \
  pnpm --filter @registro/web exec next dev --port 3100   # web su :3100
pnpm --filter @registro/web demo:school          # una scuola nuova, solo dati inventati
```

`demo:school` (`apps/web/e2e/demo-school.ts`) passa dall'API come qualsiasi client: periodi,
materie, docenti, preside, genitore, studenti, cattedre (il docente di classe insegna anche in una
seconda classe, la 5ª A, senza studenti: serve al selettore delle classi), campanelle, orario, una supplenza di
oggi, voti, assenze, una giustificazione, verifiche, comunicazioni e colloqui. Stampa le email
(password `password-di-sviluppo`) e due collegamenti per entrare **come genitore e come studente
con SPID simulato** (`/accedi/sviluppo#…`, attivo solo con `next dev`): in locale non c'è un
provider di identità, quindi lo script scrive la sessione come fanno i test dell'API. Rifiuta
database e API non locali. Le porte 3100/3101 evitano di scontrarsi con un `pnpm dev` sulle
3000/3001.

Le notifiche e le **bozze del generatore dell'orario** (`/segreteria/orario/generatore`) le
lavora il worker: senza, una bozza resta «In coda». Accanto all'API:
`node --env-file=.env apps/api/dist/worker.js` (usa la stessa `dist` della build o di
`nest start --watch`).

**Notifiche push** (NOT-3): `pnpm --filter @registro/api vapid-keys` stampa una coppia di chiavi;
mettila in `.env` con `VAPID_SUBJECT=mailto:…` e riavvia API e worker. Poi in **Notifiche** →
«Attiva su questo dispositivo». Il browser accetta il service worker solo da `https` o da
`localhost`. Senza chiavi la pagina dice che il push non è attivo e il worker lo scrive nel log.

**Conservazione del registro di protocollo** (PROT-1): `PRESERVATION_DRIVER` = `fake` (in
sviluppo e nei test, pacchetti `FAKE-…`) o `none` (nessun conservatore: si versa a mano). In
produzione `fake` è rifiutato all'avvio e il valore predefinito è `none`.

## Test end-to-end della webapp

```sh
pnpm --filter @registro/api build                # l'API compilata serve ai test
pnpm --filter @registro/web e2e                  # Playwright, Chromium
```

**In sviluppo non serve la build**: con API (`nest start --watch`) e web (`next dev`) già accesi
sulla 3101 e 3100 gli e2e li riusano (`reuseExistingServer`).
`apps/web/playwright.config.ts` avvia API (:3101) e web (:3100) se non sono già accesi, poi
`apps/web/e2e/global-setup.ts` crea una scuola nuova con `demo:school`: ogni esecuzione parte pulita e non
dipende dalle precedenti. I test usano il database di **sviluppo** `registro` (mai quello di
produzione; i test dell'API restano su `registro_test`). Ogni pagina principale passa i controlli
WCAG 2.1 AA di axe (`expectAccessible` in `apps/web/e2e/fixtures.ts`); un progetto `phone` prova le
schermate a 390 px. La prima volta: `pnpm --filter @registro/web exec playwright install chromium`.
Con un'altra coppia di porte: `E2E_API_PORT=3201 E2E_WEB_PORT=3200 pnpm --filter @registro/web e2e`
(con API e web già avviati su quelle porte, `reuseExistingServer`).

Nella CI (`.github/workflows/ci.yml`, job `e2e`) girano su un Postgres pulito: `cp .env.example .env`,
migrazioni, build dell'API, Chromium, `pnpm --filter @registro/web e2e`; le tracce dei test falliti
restano come artefatto. I flussi sono per area: `teacher`, `register`, `family`, `office` (segreteria),
`admin` (circolari, protocollo, albo, sportello, pagamenti, organi, PFI, documenti, messaggi, uscite,
calendario, recupero, statistiche), `a11y`, `phone`.

Per non disturbare API e web già accese, usa altre porte: `E2E_API_PORT=3201 E2E_WEB_PORT=3200`
(la web va compilata con `NEXT_PUBLIC_API_URL=http://localhost:3201` e servita con
`E2E_WEB_COMMAND=start`, che usa `next start` al posto di `next dev`). In CI il job `web-e2e` di
`.github/workflows/ci.yml` fa lo stesso su un database migrato da zero, con le variabili del job al
posto di `.env` (i comandi leggono `.env` solo se c'è).

I test unitari della webapp (`pnpm --filter @registro/web test`) non toccano né l'API né il
database.

## Migrazioni

1. Modifica lo schema in `packages/db/src/schema/`.
2. `pnpm --filter @registro/db db:generate --name <cosa>`; per policy, grant e funzioni:
   `pnpm --filter @registro/db exec drizzle-kit generate --custom --name <cosa>`.
3. **Rileggi l'SQL generato**, poi `db:migrate` e `pnpm test`.

Mai `drizzle-kit push`, mai un database ombra, mai modificare una migrazione già unita.
Dettagli e motivi: `docs/rules/database.md`.

## Problemi comuni

| Sintomo                                              | Causa e soluzione                                                |
|------------------------------------------------------|------------------------------------------------------------------|
| `password authentication failed for user "registro"` | stai parlando con un altro Postgres: controlla la porta 5433     |
| `Cannot connect to the Docker daemon`                | Docker Desktop è spento: `open -a Docker`                        |
| `Nest can't resolve dependencies` nei test           | test lanciato senza SWC: usa la config vitest del pacchetto      |
| tipi di un pacchetto non aggiornati                  | `pnpm build`: le app usano i pacchetti compilati in `dist/`      |
| `Ignored build scripts`                              | approva solo il necessario: `pnpm approve-builds <pkg>`          |
