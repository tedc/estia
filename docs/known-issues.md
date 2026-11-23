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
| Gli e2e da soli di «Lezioni» con due pagine nello stesso contesto (`apps/lezioni/e2e/projection.alone.ts`, la Regia finta e il muro): circa un test su venti resta fermo su un clic o su axe e dura 5-15 minuti invece di fallire a 90 s (visto il 23/11, mai di seguito) | rilanciare solo quel file (`pnpm --filter @registro/lezioni e2e:alone projection`); `bringToFront` prima di axe non basta |
| `apps/api/src/scrutiny/outcomes.e2e.test.ts` fallisce circa una volta su tre in un `TURBO_FORCE=true pnpm check` completo (PDF tronco in `expectAccessiblePdf`, poi 400 al posto di 403), da solo passa sempre | rilanciare il check; da capire se è il carico della macchina o una risorsa condivisa |
