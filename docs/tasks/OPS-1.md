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
