# INTEGRATION-NOTES — CLI-1 (client TypeScript generato dall'OpenAPI)

Branch card/cli-1.

## SQL

Nessuna migrazione: la scheda non tocca lo schema né i dati delle scuole. Nessun parametro di
scuola: il client è uno strumento per chi sviluppa, non una scelta della scuola.

## Cosa è entrato

- `packages/client` (`@registro/client`, L0, nessuna dipendenza): `packages/client/src/generate.ts` (OpenAPI 3.0
  → tipi TypeScript), `packages/client/src/client.ts` (`createClient({ baseUrl, schoolId, token, fetch })`,
  `get`, `post`, `put`, `patch`, `delete` tipizzati per percorso; non lancia per le risposte dell'API, `ok`
  + `data` oppure `error.code` stabile), `packages/client/src/cli.ts`, `packages/client/src/paths.ts` **generato** (non si
  modifica a mano, escluso da Biome).
- `apps/api/src/common/openapi-document.ts`: l'OpenAPI ora descrive i corpi (270) e le query
  validati con `ZodValidationPipe`, dallo stesso schema zod (lato `input`: default e campi
  facoltativi non sono obbligatori). `ZodValidationPipe.schema` ora è pubblico in sola lettura.
  `main.ts` usa `buildOpenApiDocument()`.
- `apps/api/src/common/openapi-offline.ts` + `apps/api/src/scripts/openapi.ts` (`pnpm --filter
  @registro/api openapi <file>`): il documento senza API né database (i pool sono pigri,
  l'indirizzo `127.0.0.1:9/openapi_offline_test` non viene mai contattato).
- `pnpm --filter @registro/client generate` (dal codice) e `generate:from -- --url …` (da
  un'API che gira, `/docs-json`) o `-- --file …`.
- Livelli: regola `client-stands-alone` in `.dependency-cruiser.cjs`; `@registro/client` è
  devDependency di `apps/api` (solo test): `pnpm-lock.yaml` cambia di 9 righe (link di workspace,
  nessun pacchetto nuovo da npm).
- Test: `packages/client/src/generate.test.ts` e `packages/client/src/client.test.ts` (13, anche a livello di tipi con
  `@ts-expect-error`); `apps/api/src/common/openapi-client.test.ts` (senza database: il file
  generato corrisponde al codice, altrimenti dice di rigenerare);
  `apps/api/src/common/cli-1.e2e.test.ts` (con il database di test: genera da `/docs-json`
  e usa il client contro l'API di test con un `fetch` su `app.inject`; `/health`, `/me`,
  `POST /school-years`, `validation_failed`, 403 sulle impostazioni, 401 senza sessione).
  **Da lanciare dall'integratore** con le variabili `TEST_*`.
- Documenti: `docs/api.md` › Client TypeScript, `docs/architecture.md` (tabella dei livelli),
  `docs/development.md` (comando), `AGENTS.md` (mappa del codice), `packages/client/AGENTS.md`.

## Voce per docs/decisions.md

```md
### 2026-11-08 — Il client TypeScript si genera dall'OpenAPI, senza dipendenze, ed è nel repository

Il client (`packages/client`) si genera dal documento che l'API serve su `/docs-json`, con un
generatore nostro di circa 260 righe invece di openapi-typescript/openapi-fetch: il documento usa
solo la parte di JSON Schema che `z.toJSONSchema` produce, e un pacchetto senza dipendenze non
porta catene di fornitura in un servizio da certificare. I corpi e le query validati con
`ZodValidationPipe` entrano nell'OpenAPI dallo stesso schema zod, così il client e chi genera il
proprio sanno cosa manda ogni rotta. `packages/client/src/paths.ts` generato è nel repository e un test senza
database fallisce se non corrisponde al codice: chi cambia una rotta rigenera
(`pnpm --filter @registro/client generate`). Nelle risposte i valori enumerati restano aperti
(`| (string & {})`), perché l'API ne aggiunge e i client devono tollerarli. La pubblicazione su
npm resta da decidere.
```

## Riga per docs/devlog.md

```md
- 2026-11-08 — CLI-1: `packages/client`, client TypeScript generato dall'OpenAPI (504 operazioni,
  270 corpi e 109 parametri di query ora descritti dagli schemi zod); `pnpm --filter
  @registro/client generate` senza database; test di aggiornamento senza database, 13 test del
  client, e2e contro l'API di test (da lanciare con il database). Restano: 250 POST e 22 GET
  senza risposta descritta (`unknown` nel client), pubblicazione su npm.
```

## Aperto / da verificare

- **Risposte non descritte**: 250 `POST` (201) e 22 `GET` non hanno `@ApiOkResponse`/
  `@ApiCreatedResponse`, quindi nel client la risposta è `unknown`. Proposta di scheda
  (facile): aggiungere i decorator con lo schema di `contracts` area per area, poi rigenerare.
- **Da verificare**: il test di aggiornamento (`openapi-client.test.ts`) obbliga ogni scheda
  che cambia le rotte a rigenerare `packages/client/src/paths.ts`. Con più agenti in parallelo il
  file generato va in conflitto: si risolve rigenerando dopo il merge, mai a mano. Se pesa troppo,
  l'alternativa è non versionare il file e generarlo nel `build` del pacchetto.
- **Da verificare**: pubblicazione su npm (nome `@registro/client`? versione legata a
  `APP_VERSION`?): decisione dell'umano; oggi il pacchetto è `private`.
- Le rotte di better-auth (`/api/auth/*`) non sono nell'OpenAPI (registrate su Fastify, non da
  Nest): il client non le copre; il login di terzi passa da OAuth (PRV-2) o da sessione.
- Le risposte non JSON (CSV, PDF) arrivano come testo o `ArrayBuffer` (`parseAs`).
- Gaps: segnare CLI-1 fatta in `docs/gaps.md`; la riga «Previsto» di `docs/api.md` ora dice solo
  la pubblicazione su npm.
