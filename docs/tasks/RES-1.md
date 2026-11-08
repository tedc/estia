# RES-1 — Prenotazioni ricorrenti, approvazione e orario

- Priorità: P2
- Area: 
- Livello: difficile
- Chi: —
- File: `apps/api/src/resources/resources.service.ts`, `packages/domain/src/bookings.ts`
- Esempio: `apps/api/src/resources/resources.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/resources`, poi `pnpm check`
- Fatto quando: togli lo skip in `apps/api/src/resources/res-1.e2e.test.ts` (`// TASK RES-1`) e fallo passare;
  la specifica dice endpoint, corpi, stati e codici di errore attesi
- Test di permesso negato che devono restare verdi: `apps/api/src/resources/resources.e2e.test.ts` (`role_required`, `not_your_booking`, `overlaps`)

**Serve una migrazione (2026-10-21).** Per rifiutare un laboratorio occupato da una lezione dell'orario, l'orario deve sapere in quale aula si fa l'ora: `timetable_entries` non ha una colonna per la risorsa. Anche l'approvazione vuole uno stato sulla prenotazione (`resource_bookings` non ne ha). Le prenotazioni «ogni martedì» da sole si possono fare senza migrazione (come `POST /meeting-slots/recurring`): se serve prima, spezzare la scheda. Per questo il livello è salito a `difficile`.

Fatto il 8/11: prenotazioni settimanali tutto o niente (`repeat`, `weeklyBookings`), `resources.needs_approval` con `status` sulla prenotazione e `POST resource-bookings/:id/approve|reject`, `timetable_entries.resource_id` (409 `resource_in_timetable`, `lessonInTheWay`), regole della scuola in `GET/POST school/booking-settings` con il blocco «Regole delle prenotazioni» in Prenotazioni; migrazioni 0227-0228 (colonne; grant e trigger `registro_guard_booking_approval`). L'ora della lezione usa le campanelle del plesso della classe; due classi nella stessa aula alla stessa ora: 422 `resource_double_booked` (la compresenza della stessa classe va).

Aperto: le settimane non saltano i giorni di chiusura del calendario (scheda a sé); nessuna notifica di approvazione, rifiuto o richiesta (serve un tipo in `NOTIFICATION_KINDS`); un'ora dell'orario in un'aula non controlla le prenotazioni già fatte; l'import CSV e la schermata dell'orario non scelgono ancora l'aula (l'API sì, `resourceId`); annullare una serie intera (`seriesId` c'è già); cambiare `needs_approval` non tocca le prenotazioni già fatte. Da verificare: se in alcuni casi per legge debba approvare la presidenza.
