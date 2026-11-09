# FUP-66 — Immagini Docker: peso, digest, indirizzo dell'API

- Priorità: P2
- Area: Esercizio (OPS-1)
- Livello: media
- Chi: —
- File: `docker/api/Dockerfile`, `docker/web/Dockerfile`, `docker/compose.production.yml`, `docs/deploy.md`
- Esempio: `scripts/check-dockerfiles.mjs`
- Controllo: `pnpm docker:check`, una build vera delle immagini, poi `pnpm check`
- Fatto quando: L'immagine api scende sotto 1,25 GB (`pnpm deploy` o peer facoltative di better-auth fuori). Le immagini di base sono fissate per digest, con Renovate che le aggiorna. L'indirizzo dell'API si legge a runtime, così una sola immagine web serve più scuole.

Aperto da OPS-1 (8/11).
