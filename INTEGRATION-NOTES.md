# PERS-13: note per l'integrazione

Branch card/pers-13. Presenze del personale ATA: orario di servizio, badge, timbrature (foglio
firme, file o API del rilevatore, a mano con motivo), mese calcolato, chiusura nella banca delle
ore, riposo compensativo dallo sportello. Nessuna migrazione generata (vincolo del compito): va
generata con `pnpm --filter @registro/db db:generate` dallo schema Drizzle
(`packages/db/src/schema/staff-attendance.ts`, colonne nuove in `schools.ts`), poi rivista contro
l'SQL qui sotto e seguita da una migrazione `_rls` scritta a mano.

## 1. SQL atteso (migrazione generata, da rivedere)

Solo aggiunte: cinque tabelle nuove, cinque colonne di `schools` con default, un CHECK su `schools`.

```sql
ALTER TABLE "schools" ADD COLUMN "staff_clock_recording" text DEFAULT 'both' NOT NULL;
ALTER TABLE "schools" ADD COLUMN "staff_tolerance_minutes" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "schools" ADD COLUMN "staff_overtime_minimum_minutes" smallint DEFAULT 0 NOT NULL;
ALTER TABLE "schools" ADD COLUMN "staff_overtime_block_minutes" smallint DEFAULT 1 NOT NULL;
ALTER TABLE "schools" ADD COLUMN "staff_off_closure_kinds" text[] DEFAULT '{local_holiday}' NOT NULL;
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_attendance_check" CHECK (
  "schools"."staff_clock_recording" in ('paper', 'digital', 'both')
  and "schools"."staff_tolerance_minutes" between 0 and 120
  and "schools"."staff_overtime_minimum_minutes" between 0 and 240
  and "schools"."staff_overtime_block_minutes" between 1 and 60);

CREATE TABLE "staff_schedules" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "weekday" smallint NOT NULL,
  "kind" text NOT NULL,
  "starts_at" time NOT NULL,
  "ends_at" time NOT NULL,
  "valid_from" date NOT NULL,
  "valid_to" date,
  "note" text,
  "recorded_by" text NOT NULL REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone, "cancelled_by" text, "cancellation_reason" text,
  CONSTRAINT "staff_schedules_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "staff_schedules_weekday_check" CHECK ("weekday" between 1 and 7),
  CONSTRAINT "staff_schedules_kind_check" CHECK ("kind" in ('shift', 'return')),
  CONSTRAINT "staff_schedules_times_check" CHECK ("ends_at" > "starts_at"),
  CONSTRAINT "staff_schedules_dates_check" CHECK ("valid_to" is null or "valid_to" >= "valid_from")
);
CREATE INDEX "staff_schedules_user_idx" ON "staff_schedules" ("user_id");

CREATE TABLE "staff_badges" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "code" text NOT NULL,
  "recorded_by" text NOT NULL REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone, "cancelled_by" text, "cancellation_reason" text,
  CONSTRAINT "staff_badges_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "staff_badges_code_check" CHECK ("code" ~ '^[0-9A-Za-z-]{1,32}$')
);
CREATE UNIQUE INDEX "staff_badges_code_idx" ON "staff_badges" ("school_id","code") WHERE "cancelled_at" is null;

CREATE TABLE "staff_clock_ins" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "date" date NOT NULL,
  "time" time NOT NULL,
  "direction" text NOT NULL,
  "source" text NOT NULL,
  "reason" text,
  "note" text,
  "batch_id" text,
  "recorded_by" text NOT NULL REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone, "cancelled_by" text, "cancellation_reason" text,
  CONSTRAINT "staff_clock_ins_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "staff_clock_ins_direction_check" CHECK ("direction" in ('in', 'out')),
  CONSTRAINT "staff_clock_ins_source_check" CHECK ("source" in ('sheet', 'device', 'api', 'manual')),
  CONSTRAINT "staff_clock_ins_reason_check" CHECK (("source" = 'manual') = ("reason" is not null and length(btrim("reason")) >= 3))
);
CREATE INDEX "staff_clock_ins_user_idx" ON "staff_clock_ins" ("user_id","date");
CREATE UNIQUE INDEX "staff_clock_ins_once_idx" ON "staff_clock_ins" ("school_id","user_id","date","time","direction") WHERE "cancelled_at" is null;

CREATE TABLE "staff_attendance_closings" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "month" text NOT NULL,
  "expected_minutes" integer NOT NULL,
  "worked_minutes" integer NOT NULL,
  "late_minutes" integer NOT NULL,
  "owed_minutes" integer NOT NULL,
  "overtime_minutes" integer NOT NULL,
  "owed_entry_id" text,
  "overtime_entry_id" text,
  "closed_by" text NOT NULL REFERENCES "users"("id"),
  "cancelled_at" timestamp with time zone, "cancelled_by" text, "cancellation_reason" text,
  CONSTRAINT "staff_attendance_closings_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "staff_attendance_closings_month_check" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT "staff_attendance_closings_minutes_check" CHECK ("expected_minutes" >= 0 and "worked_minutes" >= 0 and "late_minutes" >= 0 and "owed_minutes" >= 0 and "overtime_minutes" >= 0),
  CONSTRAINT "staff_attendance_closings_entries_check" CHECK (("owed_minutes" > 0) = ("owed_entry_id" is not null) and ("overtime_minutes" > 0) = ("overtime_entry_id" is not null)),
  CONSTRAINT "staff_attendance_closings_owed_fk" FOREIGN KEY ("school_id","owed_entry_id") REFERENCES "hour_bank_entries"("school_id","id"),
  CONSTRAINT "staff_attendance_closings_overtime_fk" FOREIGN KEY ("school_id","overtime_entry_id") REFERENCES "hour_bank_entries"("school_id","id")
);
CREATE UNIQUE INDEX "staff_attendance_closings_once_idx" ON "staff_attendance_closings" ("school_id","user_id","month") WHERE "cancelled_at" is null;

CREATE TABLE "staff_rest_requests" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL REFERENCES "schools"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "applicant_id" text NOT NULL REFERENCES "users"("id"),
  "date" date NOT NULL,
  "minutes" smallint NOT NULL,
  "note" text,
  "status" text DEFAULT 'pending' NOT NULL,
  "decided_by" text REFERENCES "users"("id"),
  "decided_at" timestamp with time zone,
  "decision_reason" text,
  "hour_bank_entry_id" text,
  "cancelled_at" timestamp with time zone, "cancelled_by" text, "cancellation_reason" text,
  CONSTRAINT "staff_rest_requests_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "staff_rest_requests_minutes_check" CHECK ("minutes" between 1 and 1440),
  CONSTRAINT "staff_rest_requests_status_check" CHECK ("status" in ('pending', 'approved', 'rejected')),
  CONSTRAINT "staff_rest_requests_decision_check" CHECK (("status" = 'pending' and "decided_by" is null and "decided_at" is null) or ("status" <> 'pending' and "decided_by" is not null and "decided_at" is not null)),
  CONSTRAINT "staff_rest_requests_rejection_check" CHECK ("status" <> 'rejected' or ("decision_reason" is not null and btrim("decision_reason") <> '')),
  CONSTRAINT "staff_rest_requests_hour_bank_check" CHECK (("status" = 'approved') = ("hour_bank_entry_id" is not null)),
  CONSTRAINT "staff_rest_requests_withdrawal_check" CHECK ("cancelled_at" is null or "status" = 'pending'),
  CONSTRAINT "staff_rest_requests_hour_bank_fk" FOREIGN KEY ("school_id","hour_bank_entry_id") REFERENCES "hour_bank_entries"("school_id","id")
);
CREATE INDEX "staff_rest_requests_applicant_idx" ON "staff_rest_requests" ("applicant_id");
```

## 2. Migrazione `_rls` (a mano, sul modello di `0142_availability_types_rls.sql` e `0083_staff_requests_rls.sql`)

```sql
-- RLS, grants and guards for the presence of the personnel (PERS-13): timetables, badges,
-- clock-ins and closings are acts, cancelled once with a reason, never edited; a rest request is
-- decided once and withdrawn only while pending. The school's choices are columns of schools.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['staff_schedules', 'staff_badges', 'staff_clock_ins',
  'staff_attendance_closings', 'staff_rest_requests']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON staff_schedules, staff_badges, staff_clock_ins,
  staff_attendance_closings, staff_rest_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason)
  ON staff_schedules, staff_badges, staff_clock_ins, staff_attendance_closings TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decided_by, decided_at, decision_reason, hour_bank_entry_id,
  cancelled_at, cancelled_by, cancellation_reason) ON staff_rest_requests TO registro_app;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['staff_schedules', 'staff_badges', 'staff_clock_ins',
    'staff_attendance_closings', 'staff_rest_requests'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint
CREATE FUNCTION registro_guard_staff_rest_request() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'pending' THEN
    RAISE EXCEPTION 'rest request already decided' USING ERRCODE = 'check_violation';
  END IF;
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'rest request withdrawn' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_staff_rest_request BEFORE UPDATE ON staff_rest_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_staff_rest_request();--> statement-breakpoint
GRANT UPDATE (staff_clock_recording, staff_tolerance_minutes, staff_overtime_minimum_minutes,
  staff_overtime_block_minutes, staff_off_closure_kinds) ON schools TO registro_app;
```

`hour_bank_entries` ha già `GRANT UPDATE` sulle colonne di annullamento (0052): la riapertura di un
mese le annulla, non serve altro.

Dopo la migrazione: `pnpm --filter @registro/db test` (nuovo `packages/db/src/staff-attendance.test.ts`;
`core-model.test.ts` controlla la RLS delle tabelle nuove) e
`pnpm --filter @registro/api test` (nuovo `apps/api/src/staff-attendance/staff-attendance.e2e.test.ts`).
L'e2e usa ottobre 2026 come mese finito: va eseguito dopo il 31/10/2026.

## 3. Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Presenze del personale: foglio firme, rilevatore o entrambi (PERS-13)

Le presenze del personale ATA stanno nel registro, con tre tabelle di atti (`staff_schedules`,
`staff_clock_ins`, `staff_attendance_closings`), i badge (`staff_badges`) e le richieste di riposo
compensativo (`staff_rest_requests`). Niente è fisso nel codice: la scuola sceglie in
`/school/staff-attendance-settings` (presidenza e DSGA, perché è materia di contrattazione
integrativa) se le presenze vengono dal foglio firme trascritto dalla segreteria, dalle timbrature
del rilevatore (file o API) o da entrambi (all'inizio entrambi, come per le firme delle supplenze
del SUB-7); la franchigia sulle ore mancanti del giorno (0), lo straordinario minimo (0) e a
blocchi (1 minuto), le chiusure che sono giorno libero (all'inizio solo la festa del patrono; le
feste nazionali sempre). Una correzione a mano è sempre possibile, con il motivo.

Il giorno si compensa (lavorate meno dovute): chi entra tardi ed esce più tardi non deve nulla;
il ritardo si mostra comunque. Un giorno senza timbrature o con un'entrata senza uscita non diventa
un debito da solo: è un'anomalia che la segreteria corregge prima di chiudere il mese. La chiusura
del mese scrive nella banca delle ore (`hour_bank_entries`, già dei docenti) le ore mancanti come
`owed` e lo straordinario come `recovered`, senza nuovi valori dell'enum; riaprire il mese annulla
la chiusura e i suoi movimenti. Il riposo compensativo si chiede dallo sportello dal credito e lo
concede chi decide le domande ATA (`schools.staff_ata_decider`), il dirigente per DSGA e presidenza;
concesso, diventa un `owed` nella banca e toglie i suoi minuti dall'orario dovuto di quel giorno.

Il rilevatore entra con un «driver» di formato (`CLOCK_FILE_FORMATS`, oggi `csv`: badge; data;
ora; verso) e con `POST staff-attendance/clock-ins/batch` per chi spinge le timbrature via API;
un'importazione prende ogni timbratura una volta sola (indice unico), quindi ricaricare un file
non raddoppia nulla.
```

## 4. Riga per `docs/devlog.md`

```markdown
- PERS-13: presenze del personale ATA. Orario di servizio a turni e rientri (DSGA), badge, timbrature dal foglio firme, dal file o dall'API del rilevatore o a mano con motivo (la scuola sceglie foglio, rilevatore o entrambi, franchigia, straordinario minimo e a blocchi, chiusure libere: `/school/staff-attendance-settings`); il mese si calcola nel dominio (`attendanceDay`, compensando il giorno), si chiude nella banca delle ore (`owed`/`recovered`) e si riapre annullando i movimenti; riposo compensativo dallo sportello dal credito. Schermata `/segreteria/presenze`, blocco «Le mie presenze» in `/personale`. Dominio 18 test, web 2, db e e2e scritti (saltati senza database). Migrazione da generare (INTEGRATION-NOTES.md); formati dei rilevatori da verificare.
```

## 5. `docs/gaps.md`

Togliere PERS-13 dalle schede libere (fatto, vedi la riga «Fatto il 8/11» nella scheda).
Schede nuove possibili (da scrivere come schede PERS nuove in docs/tasks se l'umano le vuole):

- driver per i formati di file dei rilevatori più diffusi (oltre al CSV generico);
- un driver che *legge* dal cloud del rilevatore (come `apps/api/src/payment-gateway/`, scelto con
  una variabile d'ambiente validata in `config.ts`); oggi il rilevatore deve spingere su
  `POST staff-attendance/clock-ins/batch` con una sessione della segreteria: manca un accesso con
  token per uno strumento (PRV-2) con un ambito «timbrature»;
- il foglio firme mensile stampabile per persona (oggi si trascrive a mano giorno per giorno);
- assenze per ore (`staff_absences` con `from_slot`): oggi contano solo le assenze di giorni interi;
  un permesso orario dell'ATA si scrive come timbratura a mano o con il riposo compensativo;
- e2e Playwright della schermata `/segreteria/presenze` (non scritto: serve la webapp avviata).

## 6. Da verificare

- **Formati dei rilevatori** più diffusi nelle scuole (già nella scheda): il driver `csv` legge
  badge;data;ora;verso (E/I/IN/ENTRATA, U/O/OUT/USCITA) e badge;«data ora»;verso. Un terminale
  che scrive il verso come 0/1 oggi è rifiutato riga per riga (mai indovinato).
- **CCNL scuola, ATA**: il recupero dei ritardi (art. 54) entro l'ultimo giorno del mese
  successivo; oggi i minuti mancanti entrano nella banca delle ore con la scadenza a due mesi già
  usata per i permessi brevi (`RECOVERY_MONTHS`). Se va cambiata, è un parametro della scuola
  nuovo, non una costante.
- **Straordinario autorizzato**: per il CCNL va autorizzato prima. Il registro lo calcola dalle
  timbrature e lo accredita solo alla chiusura del mese fatta dalla segreteria/DSGA; non c'è
  l'autorizzazione preventiva per giorno. Verificare con un DSGA se serve.
- **Franchigia**: interpretata come «un ammanco del giorno fino a N minuti non è dovuto» (non come
  minuti abbuonati da ogni ammanco). Valore iniziale 0.
- **Chiusure prefestive** (`school_closure`): all'inizio *non* sono giorno libero, quindi le ore
  vanno a debito nella banca (da coprire con ferie o recupero). Verificare la prassi; la scuola può
  cambiarlo nella schermata.
- **Protocollo**: la richiesta di riposo compensativo non va al protocollo (a differenza delle
  domande dello sportello). Verificare se una scuola lo vuole.
- **Chi concede il riposo**: lo stesso decisore delle domande ATA (CONF-1). Un docente con credito
  passa dallo stesso decisore; il dirigente per DSGA, vicario e collaboratori.

## 7. Cosa è stato toccato fuori dal modulo nuovo

- `apps/api/src/app.module.ts` (registrazione), `apps/api/src/school-settings/criteria.ts`
  (gruppo `STAFF_ATTENDANCE`, `staffAttendancePolicyOf`) e `school-settings.controller.ts` (due
  rotte), `apps/api/src/common/vocabulary.test.ts` (vocabolari ripetuti nei contratti);
- prefissi nuovi `ssh`, `bdg`, `clk`, `scl`, `rst` in `packages/domain/src/ids.ts` e
  `packages/contracts/src/common.ts`;
- `apps/web/src/components/shell.tsx` (voce «Presenze del personale» per `staff.admin`),
  `apps/web/src/lib/format.ts` (etichette), `apps/web/src/app/(app)/personale/page.tsx` (blocco).
