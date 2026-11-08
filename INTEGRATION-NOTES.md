# Note di integrazione — MEE-2 (colloqui generali)

Ramo card/mee-2. Nessuna migrazione generata (vincolo del compito): va generata
dall'integratore con `pnpm --filter @registro/db db:generate` dallo schema Drizzle
(`packages/db/src/schema/meetings.ts`, `packages/db/src/schema/schools.ts`), confrontata con l'SQL
qui sotto, poi la migrazione RLS a mano. Poi togli questo file.

## SQL atteso

Prima migrazione (generata, controllare che coincida):

```sql
CREATE TABLE "meeting_days" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"date" date NOT NULL,
	"from_time" text NOT NULL,
	"to_time" text NOT NULL,
	"block_minutes" smallint NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"class_group_ids" text[],
	"blocks_per_teacher" smallint DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "meeting_days_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_days_block_check" CHECK ("meeting_days"."block_minutes" between 5 and 60),
	CONSTRAINT "meeting_days_blocks_per_teacher_check" CHECK ("meeting_days"."blocks_per_teacher" between 1 and 10),
	CONSTRAINT "meeting_days_times_check" CHECK ("meeting_days"."from_time" < "meeting_days"."to_time")
);
--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD COLUMN "meeting_day_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_day_blocks_per_teacher" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_days" ADD CONSTRAINT "meeting_days_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_days" ADD CONSTRAINT "meeting_days_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_days_date_idx" ON "meeting_days" USING btree ("school_id","date");--> statement-breakpoint
ALTER TABLE "meeting_slots" ADD CONSTRAINT "meeting_slots_day_fk" FOREIGN KEY ("school_id","meeting_day_id") REFERENCES "public"."meeting_days"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meeting_slots_day_idx" ON "meeting_slots" USING btree ("meeting_day_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_meeting_day_blocks_check" CHECK ("schools"."meeting_day_blocks_per_teacher" between 1 and 10);
```

Seconda migrazione (a mano, come `0142_availability_types_rls.sql`):

```sql
-- RLS and grants for the general meeting afternoons (MEE-2): an afternoon is written once and
-- never changed nor deleted (its slots are cancelled one by one, as before). meeting_slots keeps
-- its grants: INSERT already covers meeting_day_id, and the column is never updated.
SELECT registro_enable_tenant_rls('meeting_days'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_days TO registro_app;--> statement-breakpoint
GRANT UPDATE (meeting_day_blocks_per_teacher) ON schools TO registro_app;
```

Nessun `GRANT UPDATE` su `meeting_days`: il test `packages/db/src/meeting-days.test.ts` si aspetta
`permission denied` per UPDATE e DELETE. Se `meeting_slots` ha grant di colonna in INSERT (non
dovrebbe: `GRANT INSERT` di tabella), aggiungere `meeting_day_id`.

Test da far girare con il database: `packages/db/src/meeting-days.test.ts`,
`packages/db/src/core-model.test.ts` (RLS su ogni tabella),
`apps/api/src/meetings/mee-2.e2e.test.ts`, `apps/api/src/meetings/meeting-day.e2e.test.ts`,
`apps/api/src/meetings/meetings.e2e.test.ts` (`role_required`, `not_your_teacher`, due blocchi di
fila con lo stesso docente nei ricevimenti ordinari), `apps/api/src/school-settings/criteria.e2e.test.ts`
(gruppo `meeting-settings`); nella web `apps/web/e2e/admin.e2e.ts` › «colloqui generali».

## Voce per `docs/decisions.md`

```markdown
### 2026-11-08 — Colloqui generali: un pomeriggio è un atto a sé, la regola la sceglie la scuola (MEE-2)

Un pomeriggio di colloqui generali è una riga di `meeting_days` e i suoi orari la indicano
(`meeting_slots.meeting_day_id`): così la regola «al più un colloquio per docente e per figlio»
vale solo per quei blocchi e non tocca i ricevimenti ordinari, dove due blocchi di fila con lo
stesso docente restano possibili. Quanti colloqui con lo stesso docente sono ammessi è una scelta
della scuola (`schools.meeting_day_blocks_per_teacher`, 1 all'inizio, `GET`/`POST
/school/meeting-settings`, presidenza); chi pubblica il pomeriggio può indicarne un altro numero, e
il pomeriggio tiene quello con cui è nato, anche se la scuola cambia idea dopo. Il conteggio è per
figlio, con qualunque genitore o tutore, sulle prenotazioni valide (una disdetta libera il posto).
Il codice d'errore è `one_per_teacher` (quello della scheda); `teacher_already_booked`, mai
risposto dall'API, è sparito dal dominio. Il pomeriggio non si annulla in blocco: si annullano i
suoi orari.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — MEE-2 colloqui generali: `meeting_days` (RLS, solo in aggiunta) e `meeting_slots.meeting_day_id`; `book()` rifiuta con `one_per_teacher` oltre `blocks_per_teacher` colloqui per figlio e docente nel pomeriggio; scelta della scuola `meeting_day_blocks_per_teacher` (1) in `/school/meeting-settings`; `GET /meeting-days`; schermata `/segreteria/colloqui`. Test e2e dell'API e RLS scritti, da far girare con il database dopo le migrazioni. Aperto: annullare un pomeriggio intero.
```

## `docs/gaps.md` e `memory/current-task.md`

- `docs/gaps.md`: togliere la riga di MEE-2 (scheda fatta).
- Nessuna nuova mancanza obbligatoria; possibile scheda nuova (facile/media): «annullare un
  pomeriggio di colloqui generali in blocco» (`POST meeting-days/:id/cancel`, annulla gli orari e
  le prenotazioni con lo stesso motivo; serve `cancellationColumns` su `meeting_days`, migrazione
  additiva con `GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)`).

## Cambiamenti di contratto (additivi)

- `PublishMeetingDaySchema`: `blocksPerTeacher` facoltativo (1–10).
- `POST /meeting-days` risponde con `MeetingDayResultSchema` (= `RecurringSlotsResultSchema` +
  `id`, `teachers`, `slots`, `blocksPerTeacher`): i client che leggevano `ids` continuano a funzionare.
- `BookableMeetingSlotSchema`: `meetingDayId` (nullable).
- Nuovi: `MeetingDaySchema`, `MeetingSettingsSchema`, prefisso `mtd` (`meetingDay`).

## Da verificare

- Il limite per figlio: la scheda dice «una famiglia prenota al più un blocco per docente e per
  figlio»; contato per studente (con qualunque genitore). Una scuola che volesse contarlo per
  famiglia (fratelli nella stessa classe con lo stesso docente) oggi non può: se serve, è
  un'altra scelta della scuola.
- Il massimo di 10 colloqui per docente in un pomeriggio è un tetto tecnico (oltre è un
  ricevimento ordinario), non normativo.
- `meeting-day.e2e.test.ts` si aspettava `teacher_already_booked`, `mee-2.e2e.test.ts` e la
  scheda `one_per_teacher`: tenuto `one_per_teacher` e aggiornato il primo test.
