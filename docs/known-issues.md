# Problemi noti

Problemi che conosciamo e il modo per aggirarli. Quando uno si risolve, si toglie da qui e si
annota in `docs/devlog.md`.

| Problema                                                      | Aggiramento                                                  |
|---------------------------------------------------------------|--------------------------------------------------------------|
| La porta 5432 può essere occupata da altri Postgres locali    | il compose usa la 5433 (`docker-compose.yml`)                |
| Turbo raccoglie telemetria anonima                            | `pnpm exec turbo telemetry disable` sulla propria macchina   |
| Cambiare `docker/postgres-init/` non ha effetto su un volume esistente | `docker compose down -v` (cancella i dati di sviluppo) |
| Gli e2e della webapp assumono un giorno di lezione (da lunedì a venerdì): di sabato e domenica i test del registro di oggi falliscono | lanciarli nei giorni feriali; la scuola di prova usa la data di oggi |
| Tra mezzanotte e l'una (ora italiana) `grant-roles.e2e.test.ts` «hands the school over…» fallisce: il giorno italiano e quello UTC non coincidono | rilanciare dopo l'una; da correggere confrontando le date nello stesso fuso |
