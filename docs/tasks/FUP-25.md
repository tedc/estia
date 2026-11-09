# FUP-25 — Prenotazioni: giorni di chiusura, serie intera, cambio di approvazione

- Priorità: P2
- Area: Risorse (RES-1)
- Livello: media
- Chi: —
- File: `apps/api/src/resources/resources.service.ts`, `packages/domain/src/bookings.ts`, `apps/api/src/resources/resources.controller.ts`, `apps/web/src/app/(app)/prenotazioni`
- Esempio: `POST /meeting-slots/recurring` in `apps/api/src/meetings/meetings.service.ts`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Le prenotazioni settimanali saltano i giorni di chiusura del calendario della scuola (`calendar_closures`), dicendo quante date ha saltato. `POST resource-bookings/series/:seriesId/cancel` annulla con motivo tutta la serie futura. Cambiare `needs_approval` di una risorsa non tocca le prenotazioni già fatte e la schermata lo dice; le nuove regole sono nel dominio con i loro test.

Aperto da RES-1 (8/11).
