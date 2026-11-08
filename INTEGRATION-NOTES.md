# RES-1: note per l'integrazione

Branch card/res-1. Nessun database toccato, nessun file in `packages/db/drizzle/`: lo schema
Drizzle è cambiato, la migrazione va generata (`pnpm --filter @registro/db db:generate`) e
rivista, poi va aggiunta la migrazione `_rls` scritta a mano qui sotto.

## 1. Migrazione generata (attesa, da confrontare)

```sql
CREATE TYPE "public"."resource_booking_status" AS ENUM('pending', 'approved');
ALTER TABLE "resources" ADD COLUMN "needs_approval" boolean DEFAULT false NOT NULL;
ALTER TABLE "resource_bookings" ADD COLUMN "series_id" text;
ALTER TABLE "resource_bookings" ADD COLUMN "status" "resource_booking_status" DEFAULT 'approved' NOT NULL;
ALTER TABLE "resource_bookings" ADD COLUMN "approved_by" text;
ALTER TABLE "resource_bookings" ADD COLUMN "approved_at" timestamp with time zone;
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_approved_by_users_id_fk"
  FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE INDEX "resource_bookings_series_idx" ON "resource_bookings" USING btree ("series_id");
ALTER TABLE "timetable_entries" ADD COLUMN "resource_id" text;
ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_resource_fk"
  FOREIGN KEY ("school_id","resource_id") REFERENCES "public"."resources"("school_id","id")
  ON DELETE no action ON UPDATE no action;
CREATE INDEX "timetable_entries_resource_idx" ON "timetable_entries" USING btree ("resource_id");
ALTER TABLE "schools" ADD COLUMN "booking_max_minutes" smallint DEFAULT 480 NOT NULL;
ALTER TABLE "schools" ADD COLUMN "booking_max_repeat_weeks" smallint DEFAULT 40 NOT NULL;
ALTER TABLE "schools" ADD COLUMN "booking_timetable_blocks" boolean DEFAULT true NOT NULL;
ALTER TABLE "schools" ADD COLUMN "booking_unknown_bell_blocks_day" boolean DEFAULT true NOT NULL;
ALTER TABLE "schools" ADD COLUMN "booking_approvers" text DEFAULT 'office' NOT NULL;
ALTER TABLE "schools" ADD CONSTRAINT "schools_booking_max_minutes_check"
  CHECK ("schools"."booking_max_minutes" between 15 and 1440);
ALTER TABLE "schools" ADD CONSTRAINT "schools_booking_max_repeat_weeks_check"
  CHECK ("schools"."booking_max_repeat_weeks" between 1 and 60);
```

Tutto additivo, con valori predefiniti: le prenotazioni esistenti diventano `approved`, le
risorse esistenti non chiedono approvazione, le ore dell'orario esistenti non hanno aula.

## 2. Migrazione `_rls` da scrivere a mano

Nessuna tabella nuova: la RLS di `resources`, `resource_bookings`, `timetable_entries` e
`schools` c'è già (0066 e precedenti). Servono solo i grant di colonna e una guardia.

```sql
-- Grants for RES-1 (bookings with approval, lessons in a room, the school's booking rules).
-- SELECT and INSERT on the tables are already granted (0066 and the timetable migration): new
-- columns are covered by table-level grants. Only UPDATE is per column.
GRANT UPDATE (needs_approval) ON resources TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, approved_by, approved_at) ON resource_bookings TO registro_app;--> statement-breakpoint
GRANT UPDATE (booking_max_minutes, booking_max_repeat_weeks, booking_timetable_blocks,
  booking_unknown_bell_blocks_day, booking_approvers) ON schools TO registro_app;--> statement-breakpoint

-- An approval is an act: once approved, a booking never goes back to pending and its approval
-- is not rewritten (it can still be cancelled with a reason).
CREATE FUNCTION registro_guard_booking_approval() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'approved' AND (NEW.status IS DISTINCT FROM OLD.status
      OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
      OR NEW.approved_at IS DISTINCT FROM OLD.approved_at) THEN
    RAISE EXCEPTION 'resource booking % is already approved', OLD.id USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER guard_booking_approval BEFORE UPDATE OF status, approved_by, approved_at
ON resource_bookings FOR EACH ROW EXECUTE FUNCTION registro_guard_booking_approval();
```

Da controllare: se `INSERT` su `timetable_entries` è concesso a livello di tabella (sì nelle
migrazioni attuali) la nuova colonna `resource_id` è già scrivibile in inserimento; non serve
`UPDATE (resource_id)`: un'ora si chiude e se ne apre un'altra.

## 3. Test da far girare con il database

- `packages/db/src/resources.test.ts`: la prenotazione in attesa tiene l'orario; si aggiornano
  solo stato e approvazione (`purpose` → `permission denied`).
- `apps/api/src/resources/res-1.e2e.test.ts` (tolto lo skip, ora `skipIf(!HAS_TEST_DATABASE)`):
  settimanale tutto o niente, lezione dell'orario, approvazione, rifiuto, chi approva,
  `too_many_repeats`, `timetableBlocks: false`, `POST resources/:id/approval`. Ho spostato il
  primo martedì da «almeno 7» a «almeno 8 giorni» avanti: di martedì dopo le 10:30 la prenotazione
  `plusWeeks(-1)` cadeva nel passato (400 `in_the_past` invece di 409 `overlaps`).
- `apps/api/src/school-settings/criteria.e2e.test.ts`: `booking-settings` nella lista dei gruppi.
- `apps/api/src/resources/resources.e2e.test.ts`: invariato, deve restare verde.
- `apps/web/e2e/admin.e2e.ts`: regole salvate dalla presidenza, prenotazione settimanale del docente.

## 4. Voce per `docs/decisions.md`

```md
### 2026-11-08 — Prenotazioni settimanali, approvazione e orario delle aule (RES-1)

Una prenotazione «ogni settimana fino al» è una riga per settimana con lo stesso `series_id`,
inserite in un'unica istruzione: se una settimana è occupata il vincolo di esclusione rifiuta
tutto (409 `overlaps`), niente prenotazioni a metà. La settimana segue l'orologio italiano: col
cambio dell'ora legale l'ora resta la stessa. Una risorsa può chiedere l'approvazione
(`resources.needs_approval`): le sue prenotazioni nascono `pending` e tengono già l'orario
(primo arrivato), finché chi approva le approva o le rifiuta; il rifiuto è un annullamento con
il motivo, così l'atto resta. L'orario dice in quale aula si fa un'ora
(`timetable_entries.resource_id`): in quell'ora la risorsa non si prenota (409
`resource_in_timetable`). Nulla è fisso: la durata massima, le settimane massime, se l'orario
blocca, se un'ora senza campanella occupa tutto il giorno e chi approva (segreteria o solo
presidenza) sono scelte della scuola (`schools.booking_*`, `GET/POST school/booking-settings`),
con i valori di prima come punto di partenza. Senza orario delle campanelle si preferisce
rifiutare che sovrapporre: la lezione occupa la giornata, finché la scuola non inserisce le ore
o non sceglie diversamente.
```

## 5. Riga per `docs/devlog.md`

```md
- 2026-11-08 — RES-1: prenotazioni settimanali tutto o niente, risorse con approvazione
  (`pending` → `approved`, rifiuto = annullamento), aule nell'orario che bloccano le prenotazioni,
  regole della scuola in `GET/POST school/booking-settings` con il blocco in Prenotazioni. Dominio 7 test
  su `bookings`, e2e RES-1 senza skip (6 casi). Migrazione da generare (INTEGRATION-NOTES.md).
```

## 6. Aperto / da verificare

- **Da verificare**: se chi approva debba essere la presidenza per legge o regolamento in
  alcuni casi (per esempio l'aula magna per assemblee). Ora è una scelta della scuola, con la
  segreteria come valore iniziale.
- Le prenotazioni settimanali non saltano i giorni di chiusura del calendario (festività,
  sospensioni): il test della scheda vuole quattro settimane consecutive anche se una cade l'8
  dicembre. Una scelta della scuola «salta i giorni di chiusura» (come i colloqui ricorrenti) è
  una scheda a sé.
- Nessuna notifica a chi ha prenotato quando la prenotazione è approvata o rifiutata, né a chi
  approva quando arriva una richiesta: servirebbe un tipo nuovo in `NOTIFICATION_KINDS`.
- Creare un'ora dell'orario in un'aula non controlla le prenotazioni già fatte in quell'ora: per
  ora prevalgono le prenotazioni esistenti; la segreteria le vede nella settimana della risorsa.
- L'import CSV dell'orario non ha ancora una colonna per l'aula; la schermata dell'orario non
  permette ancora di scegliere l'aula (lo fa l'API, `resourceId` in `POST timetable-entries`).
- Annullare una serie intera: oggi si annulla settimana per settimana (`seriesId` c'è già per
  un `POST resource-bookings/series/:id/cancel` futuro).
- Cambiare `needs_approval` non tocca le prenotazioni già fatte.
