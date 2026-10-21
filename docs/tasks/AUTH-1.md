# AUTH-1 — Prova completa SPID/CIE con iam-proxy-italia

- Priorità: P1
- Area: Accesso e identità
- Livello: umano
- Chi: — (serve l'umano: 5-7 GB di disco e una riga in `/etc/hosts` con `sudo`)
- File: `docs/auth.md`, `docker/iam-proxy/docker-compose.override.yml`
- Esempio: `docs/auth.md` › Provare SPID in locale
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un accesso SPID con il validatore in docker arriva fino alla sessione, e i passi
  sono scritti in `docs/auth.md`
