# OPS-1 — Dockerfile di produzione per api e web

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `docker/`, `docs/deploy.md`
- Esempio: `docker/postgres-init`
- Controllo: `docker build` delle due immagini, poi `pnpm check`
- Fatto quando: le due immagini si costruiscono, girano come utente non root e `docs/deploy.md` dice
  come avviarle

Fatto il 8/11: `docker/api/Dockerfile` (API, worker, migrazioni) e `docker/web/Dockerfile` (Next.js standalone), utente `node`, `HEALTHCHECK`; `docker/compose.production.yml` per l'installazione in proprio con ClamAV; `pnpm docker:check` li controlla senza Docker; `docs/deploy.md` dice come costruirle e avviarle. Il `docker build` vero resta da provare.
