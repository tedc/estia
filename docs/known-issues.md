# Problemi noti

Problemi che conosciamo e il modo per aggirarli. Quando uno si risolve, si toglie da qui e si
annota in `docs/devlog.md`.

| Problema                                                      | Aggiramento                                                  |
|---------------------------------------------------------------|--------------------------------------------------------------|
| La porta 5432 può essere occupata da altri Postgres locali    | il compose usa la 5433 (`docker-compose.yml`)                |
| Turbo raccoglie telemetria anonima                            | `pnpm exec turbo telemetry disable` sulla propria macchina   |
| Cambiare `docker/postgres-init/` non ha effetto su un volume esistente | `docker compose down -v` (cancella i dati di sviluppo) |
