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

Fatto il 8/11: `docker/api/Dockerfile` (API, worker, migrazioni) e `docker/web/Dockerfile` (Next.js standalone), utente `node`, `HEALTHCHECK`; `docker/compose.production.yml` per l'installazione in proprio con ClamAV; `pnpm docker:check` li controlla senza Docker; `docs/deploy.md` dice come costruirle e avviarle. Provato il 9/11 con Docker vero: le due immagini si costruiscono (`docker build --check` senza avvisi), `id -u` dà 1000 in entrambe, la web risponde 200 e l'API risponde `/health` con il database di sviluppo. Aperti: peso dell'immagine api (1,25 GB), digest delle immagini di base, un'immagine web per indirizzo dell'API, ricetta Coolify da confermare.
