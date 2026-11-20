# Estia

**La scuola, insieme.** Registro elettronico **open source** per le scuole italiane. Licenza AGPL-3.0.

Identità visiva e uso del marchio: `docs/brand.md`. Tavola di presentazione: `docs/design/estia.html`.
Minisito informativo: `site/index.html`; anteprima e pubblicazione GitHub Pages in `docs/site.md`.

> **Stato: fondamenta (ottobre 2026).** Non ancora utilizzabile da una scuola. Cosa c'è e cosa
> manca: `ROADMAP.md`.

## Perché

I registri più diffusi sono strumenti chiusi pensati per la segreteria. Questo progetto vuole
un registro aperto, installabile in proprio o usabile come servizio certificato, costruito
attorno al lavoro vero di chi insegna, con API pubbliche e integrazioni.

## Avvio rapido

```sh
pnpm install && cp .env.example .env
docker compose up -d
pnpm build && pnpm --filter @registro/db db:migrate
pnpm dev        # web su http://localhost:3000 · API su http://localhost:3001/docs
```

Guida completa: `docs/development.md`.

## Documentazione

| Documento               | Contenuto                                   |
|-------------------------|---------------------------------------------|
| `AGENTS.md`             | guida per contributori e agenti AI          |
| `docs/architecture.md`  | come è fatto                                |
| `docs/contributing.md`  | come contribuire, con ricette               |
| `docs/roadmap.md`       | fasi e traguardi                            |
| `SECURITY.md`           | segnalare una vulnerabilità                 |

## Licenza

GNU Affero General Public License v3.0 o successiva (`LICENSE`). Chi offre questo software come
servizio deve rendere disponibile il codice delle proprie modifiche.
