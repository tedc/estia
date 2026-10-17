# Messa in produzione

> **Da completare** (fase 1): mancano i Dockerfile di produzione (`docs/gaps.md`).

## Nostro servizio

- Coolify su server in UE; Postgres gestito con backup cifrati e ripristino provato.
- Due URL di database: `MIGRATION_DATABASE_URL` (proprietario, solo per le migrazioni, eseguite
  dalla pipeline di rilascio) e `DATABASE_URL` (ruolo `registro_app`, per l'API).
- Le migrazioni si applicano **prima** di avviare la nuova versione e sono solo additive, quindi
  la versione precedente continua a funzionare durante il rilascio.

## Installazione in proprio (scuole)

Stesse immagini, un `docker compose` con Postgres, una sola scuola configurata. Il ruolo
`registro_app` va creato come in `docker/postgres-init/01-roles.sql`, con una password vera.
