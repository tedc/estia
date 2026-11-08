# Integration notes: OPS-1 (Dockerfile di produzione per api e web)

Branch card/ops-1. Nessun dato di scuola, nessuna scelta della scuola: **nessuna migrazione**,
nessuna colonna, nessuna RLS, nessun parametro in `school-settings`.

## SQL

Nessuno.

## Che cosa è entrato

| File                                                 | Che cosa                                                                                                                                                                                                               |
|------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `docker/api/Dockerfile`                              | build multi-stadio; runtime con sole dipendenze di produzione, utente `node`, healthcheck su `/health`; stessa immagine per API, worker (`node dist/worker.js`) e migrazioni (`node /app/packages/db/dist/migrate.js`) |
| `docker/web/Dockerfile`                              | Next.js `standalone`, utente `node`; `NEXT_PUBLIC_API_URL` come build arg                                                                                                                                              |
| `.dockerignore`                                      | fuori `.env*`, `node_modules`, `dist`, `.next`, `storage`, `apps/web/storage`, `tools`, `docs`, `.git`                                                                                                                 |
| `docker/compose.production.yml`                      | installazione in proprio: postgres:18, migrate, api, worker, web, clamav/clamav:1.4                                                                                                                                    |
| `docker/postgres-init-production/01-roles.sh`        | ruoli `registro_app`/`registro_auth` con password da variabili d'ambiente                                                                                                                                              |
| `docker/production.env.example`                      | variabili da riempire per il compose di produzione                                                                                                                                                                     |
| `scripts/check-dockerfiles.mjs`                      | `pnpm docker:check`, aggiunto a `pnpm check`                                                                                                                                                                           |
| `apps/web/next.config.ts`                            | `outputFileTracingRoot` alla radice del monorepo (bundle in «.next/standalone/apps/web/server.js»)                                                                                                                     |
| `docs/deploy.md`, `docs/development.md`, `AGENTS.md` | come costruire e avviare; nuovo comando; mappa del codice                                                                                                                                                              |

Provato in locale senza Docker: `pnpm --filter @registro/web build` produce
«.next/standalone/apps/web/server.js»; l'installazione filtrata
`pnpm install --frozen-lockfile --prod --ignore-scripts --filter '@registro/api...'` funziona con il
lockfile attuale e collega `@registro/*` ai pacchetti del workspace;
`docker compose -f docker/compose.production.yml config` è valido.

## Voce per docs/decisions.md

```md
## 2026-11-08 — Immagini di produzione: due Dockerfile, utente non root, controllo senza Docker

Due immagini dalla radice del repository: `docker/api/Dockerfile` (API, worker e migrazioni sulla
stessa immagine, cambia solo il comando) e `docker/web/Dockerfile` (server `standalone` di
Next.js). Base `node:22-bookworm-slim` (glibc: nessuna sorpresa con i binari nativi), pnpm alla
versione di `packageManager`, installazione con lockfile congelato; nel runtime solo le
dipendenze di produzione, codice di proprietà di root e processo come `node` (uid 1000), unica
cartella scrivibile quella degli allegati locali. `NEXT_PUBLIC_API_URL` entra nel pacchetto del
browser alla costruzione: un'immagine web per indirizzo dell'API. `pnpm docker:check`
(`scripts/check-dockerfiles.mjs`) controlla i Dockerfile dentro `pnpm check` senza demone né rete:
tag fissi, ultimo stadio non root con `HEALTHCHECK`, ogni `package.json` del workspace copiato,
versioni allineate a `package.json`. Per l'installazione in proprio `docker/compose.production.yml`
con Postgres, ClamAV e ruoli creati con password da variabili d'ambiente.
```

## Riga per docs/devlog.md

```md
- 2026-11-08 — OPS-1: Dockerfile di produzione per api (con worker e migrazioni) e web (Next.js standalone), utente `node`, healthcheck; `docker/compose.production.yml` con ClamAV per l'installazione in proprio; `pnpm docker:check` in `pnpm check`; `docs/deploy.md` riscritto. Nessuna migrazione. Da fare: un `docker build` vero delle due immagini.
```

## docs/gaps.md

Togliere la riga OPS-1 (o segnarla fatta) dopo un `docker build` riuscito delle due immagini.

## Da verificare / lasciato aperto

- **`docker build` mai eseguito** (vietato in questa sessione: scarica immagini). Da lanciare:
  `docker build -f docker/api/Dockerfile -t registro-api .` e
  `docker build -f docker/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 -t registro-web .`,
  poi `docker run --rm registro-api id -u` (atteso 1000) e lo stesso per `registro-web`. Facoltativo:
  `docker build --check -f docker/api/Dockerfile .` (lint di BuildKit; risolve le immagini di base).
- Nel build il `prepare` della radice lancia `git config … || true`: nell'immagine slim non c'è git,
  il comando fallisce in silenzio come previsto. Se pnpm 11 si ferma lo stesso, aggiungere
  `--ignore-scripts` all'install dello stadio `build` e poi `pnpm rebuild @swc/core esbuild`.
- **Dimensione dell'immagine api** (~600 MB di `node_modules`): `better-auth` dichiara peer
  facoltativi (next, playwright, …) che il lockfile risolve nel workspace, quindi l'installazione di
  produzione li porta con sé. Si può ridurre con `pnpm deploy` o escludendo i peer facoltativi; non
  è un problema di sicurezza, solo di peso.
- **Indirizzo dell'API nella web a tempo di build**: se serve una sola immagine web per tutti gli
  ambienti, la web deve leggere l'indirizzo a runtime (per esempio da una route `/config`). Scheda
  nuova, se l'umano la vuole.
- Immagini di base con tag (`node:22-bookworm-slim`, `postgres:18`, `clamav/clamav:1.4`), non con
  digest: per la certificazione conviene fissarle per digest e aggiornarle con Renovate/Dependabot.
- `apps/web/storage/` contiene file committati (allegati di prova di un'altra sessione?): restano
  fuori dalle immagini via `.dockerignore`, ma forse vanno tolti dal repository e aggiunti a
  `.gitignore`.
- Coolify: la ricetta in `docs/deploy.md` (comando delle migrazioni come pre-deploy, worker come
  seconda applicazione) va confermata sul pannello vero.
