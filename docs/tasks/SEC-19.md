# SEC-19 — Dipendenze, CI e contenitori

- Priorità: P2
- Area: Sicurezza › Catena di fornitura e installazione
- Livello: facile
- Chi: —
- File: le versioni in `apps/web/package.json` e `apps/api/package.json`, `pnpm-lock.yaml`, la CI
  `.github/workflows/ci.yml`, il Postgres di sviluppo `docker-compose.yml` (riga 10), il compose di
  produzione `docker/compose.production.yml`, `docs/deploy.md` (righe 85-86)
- Esempio: `.github/workflows/pages.yml`, che ha già `permissions` e `persist-credentials: false`
- Controllo: `pnpm audit --prod --audit-level=moderate` senza avvisi, `lsof -iTCP:5433 -sTCP:LISTEN` mostra
  solo `127.0.0.1`, `docker compose -f docker/compose.production.yml config` valido, poi `pnpm check` e
  `pnpm build`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B21, B22, B23, I6,
I7). Next 16.4.2, Fastify 5.12.5 e fast-uri hanno avvisi noti, oggi non raggiungibili. `ci.yml` non ha
`permissions` e le azioni sono fissate per tag. Il Postgres di sviluppo ascolta su tutte le interfacce
con il superutente registro con la password registro. Il compose di produzione non irrobustisce i contenitori e mette
tutto su una rete. Per chi installa in proprio i backup sono una riga.

Fatto quando:

1. `next` almeno 16.4.5, `fastify` almeno 5.12.6, `overrides` per `fast-uri`; `pnpm audit --prod` in CI;
   Renovate o Dependabot attivo (anche per le azioni).
2. `ci.yml` ha `permissions: contents: read`, `persist-credentials: false` sui checkout e azioni fissate
   per SHA.
3. `docker-compose.yml` pubblica `127.0.0.1:5433:5432`.
4. Il compose di produzione: reti separate (il database solo verso api, worker e migrate),
   `read_only` con `tmpfs`, `cap_drop: [ALL]`, `no-new-privileges`, immagini per digest.
5. `docs/deploy.md`: una procedura di backup cifrato fuori dal server con prova di ripristino, la custodia
   delle chiavi, la cifratura del disco e del bucket, `sslmode=verify-full` per un database su un'altra
   macchina.
