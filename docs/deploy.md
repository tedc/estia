# Messa in produzione

> **Da completare** (fase 1): mancano i Dockerfile di produzione (`docs/gaps.md`).

## Nostro servizio

- Coolify su server in UE; Postgres gestito con backup cifrati e ripristino provato.
- Tre URL di database: `MIGRATION_DATABASE_URL` (proprietario, solo per le migrazioni, eseguite
  dalla pipeline di rilascio), `DATABASE_URL` (ruolo `registro_app`, dati delle scuole) e
  `AUTH_DATABASE_URL` (ruolo `registro_auth`, solo login).
- Il proprietario dello schema deve avere `BYPASSRLS` (o essere superuser): le tabelle hanno
  `FORCE ROW LEVEL SECURITY` e la funzione `registro_memberships_of` gira con i suoi permessi.
- `AUTH_SECRET` diverso per ogni ambiente, almeno 32 caratteri casuali, in un gestore di segreti.
- Le migrazioni si applicano **prima** di avviare la nuova versione e sono solo additive, quindi
  la versione precedente continua a funzionare durante il rilascio.

## Installazione in proprio (scuole)

Stesse immagini, un `docker compose` con Postgres, una sola scuola configurata. I ruoli
`registro_app` e `registro_auth` vanno creati come in `docker/postgres-init/01-roles.sql`, con
password vere.
