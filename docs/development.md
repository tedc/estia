# Sviluppo

## Requisiti

| Strumento      | Versione | Note                                                       |
|----------------|----------|------------------------------------------------------------|
| Node.js        | 22+      | `.nvmrc`; serve `process.loadEnvFile` e `require(esm)`     |
| pnpm           | 11       | fissato in `package.json` › `packageManager`               |
| Docker Desktop | recente  | per Postgres di sviluppo (`docker-compose.yml`)            |

## Primo avvio

```sh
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

## Comandi

| Comando                                  | Cosa fa                                                    |
|------------------------------------------|------------------------------------------------------------|
| `pnpm check`                             | lint + typecheck + test + livelli + percorsi nei documenti |
| `pnpm test`                              | tutti i test (quelli RLS richiedono Postgres attivo)       |
| `pnpm typecheck`                         | TypeScript su tutti i pacchetti                            |
| `pnpm lint` / `pnpm format`              | Biome: controlla / formatta                                |
| `pnpm layers`                            | verifica i livelli tra pacchetti                           |
| `pnpm docs:check`                        | verifica che i percorsi citati nei `.md` esistano          |
| `pnpm --filter @registro/db db:generate` | genera la migrazione dallo schema Drizzle                  |
| `pnpm --filter @registro/db db:migrate`  | applica le migrazioni (come proprietario dello schema)     |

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
