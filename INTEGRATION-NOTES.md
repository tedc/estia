# INTEGRATION-NOTES — HYB-10 (colloqui e pagella tra carta e registro)

Ramo card/hyb-10, costruito sopra card/hyb-1 (unito con `git merge card/hyb-1`: le note di
HYB-1 sono sul suo ramo, qui sostituite da queste). Scheda: `docs/tasks/HYB-10.md`.

## SQL (una migrazione schema + una RLS, numeri dopo l'ultima unita)

Lo schema Drizzle è già scritto (`packages/db/src/schema/{schools,meetings,scrutiny}.ts`,
`ATTACHMENT_OWNER_KINDS` in `packages/domain/src/vocabulary.ts`): `pnpm --filter @registro/db
db:generate --name hyb_10_family_acts` deve generare esattamente la parte «schema» qui sotto
(controllarla contro questo testo); la parte RLS va scritta a mano in un file `…_rls.sql`.

### Schema

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'report_card_receipt';--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "meeting_booking_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "report_card_receipt_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "booked_by" text;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "held_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD COLUMN "held_by" text;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_booked_by_users_id_fk" FOREIGN KEY ("booked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_held_by_users_id_fk" FOREIGN KEY ("held_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_bookings" ADD CONSTRAINT "meeting_bookings_held_check" CHECK (("meeting_bookings"."held_at" is null) = ("meeting_bookings"."held_by" is null));--> statement-breakpoint
CREATE TABLE "report_card_acknowledgements" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"acknowledged_by" text NOT NULL,
	CONSTRAINT "report_card_acknowledgements_school_id_id_unique" UNIQUE("school_id","id")
);--> statement-breakpoint
CREATE TABLE "report_card_paper_receipts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"student_id" text NOT NULL,
	"guardian_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "report_card_paper_receipts_school_id_id_unique" UNIQUE("school_id","id")
);--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_acknowledgements" ADD CONSTRAINT "report_card_acknowledgements_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_guardian_id_users_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_card_paper_receipts" ADD CONSTRAINT "report_card_paper_receipts_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "report_card_acknowledgements_person_unique" ON "report_card_acknowledgements" USING btree ("school_id","scrutiny_id","student_id","acknowledged_by");--> statement-breakpoint
CREATE UNIQUE INDEX "report_card_paper_receipts_standing_unique" ON "report_card_paper_receipts" USING btree ("school_id","scrutiny_id","student_id") WHERE "report_card_paper_receipts"."cancelled_at" is null;
```

### RLS, permessi e guardie (file `…_hyb_10_family_acts_rls.sql`, modello 0142/0193)

```sql
-- RLS, grants and guards for meetings and report cards between paper and register (HYB-10).
-- A confirmation of the pagella is written once and never changed; a paper receipt is written
-- once and only cancelled, with a reason; «colloquio avvenuto» is written once on the booking.
SELECT registro_enable_tenant_rls('report_card_acknowledgements'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON report_card_acknowledgements TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('report_card_paper_receipts'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON report_card_paper_receipts TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON report_card_paper_receipts TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON report_card_paper_receipts FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- booked_by is written with the booking (INSERT already granted); only the held mark is updated.
GRANT UPDATE (held_at, held_by) ON meeting_bookings TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_guard_meeting_held() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.held_at IS NOT NULL
     AND (NEW.held_at IS DISTINCT FROM OLD.held_at OR NEW.held_by IS DISTINCT FROM OLD.held_by) THEN
    RAISE EXCEPTION 'meeting already marked held' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_meeting_held BEFORE UPDATE OF held_at, held_by ON meeting_bookings
FOR EACH ROW EXECUTE FUNCTION registro_guard_meeting_held();--> statement-breakpoint
GRANT UPDATE (meeting_booking_channel, report_card_receipt_channel) ON schools TO registro_app;
```

Test che girano con il database (saltati qui): `packages/db/src/report-card-receipts.test.ts`
(RLS, unicità, permessi, chiavi della stessa scuola, colonna `held_*`), e2e
`apps/api/src/meetings/hyb-10.e2e.test.ts` (prenotazione per conto, elenco del giorno,
«avvenuto», presa visione nel registro, consegna su carta con scansione e annullamento, scelte
della scuola), `apps/api/src/school-settings/criteria.e2e.test.ts` (gruppo `family-act-settings`).
Da far girare anche gli e2e già esistenti dei colloqui (`meetings.e2e`, `mee-2`, `mee-3`,
`meeting-day`) e degli scrutini (`outcomes.e2e`, `scr-3`): `book` e `reportCardsOf` sono cambiati.

## Cosa è entrato

- Dominio `packages/domain/src/family-acts.ts` (sopra `paper-or-register.ts` di HYB-1):
  `FamilyActPolicy` e `DEFAULT_FAMILY_ACT_POLICY` (tutti e due `both`), `familyActPolicyOf`,
  `checkBookingChannel` (`register_booking_not_used`, `on_behalf_booking_not_used`),
  `checkMeetingHeld`, `reportCardReceiptProgress` (= `actProgress`),
  `checkReportCardAcknowledgement`, `checkReportCardPaperReceipt` (= `checkPaperRecord` con
  `scrutiny_open`, `signed_on_in_future`, `signed_on_too_early`), `reportCardReceiptSummary`.
  Prefissi nuovi `rca`, `rcp`; allegato `report_card_receipt`.
- Contratti `packages/contracts/src/family-acts.ts`; `BookMeetingSchema.guardianId`,
  `bookedByName`/`heldAt` nelle prenotazioni, `bookInRegister` negli orari prenotabili,
  `receipt` nelle pagelle dello studente.
- API: gruppo `FAMILY_ACTS` in `criteria.ts` (`GET/POST /school/family-act-settings`);
  `MeetingsService.book` per conto (docente nei suoi orari, segreteria in tutti; notifica e
  promemoria al genitore, `audit_log` con `onBehalfOf`), `markHeld`, `dayMeetings`
  (`GET /meeting-bookings?date=`); `students/:id/meeting-slots` anche per i docenti della classe
  (solo i loro orari); `ReportCardReceiptsService`/`Controller` (presa visione, consegna su carta,
  annullamento, riepilogo della classe); `reportCardsOf` con `receipt`; allegato
  `report_card_receipt` solo per l'amministrazione.
- Web: `apps/web/src/components/family-acts.tsx` (`FamilyActSettingsBlock`,
  `BookForFamilyDialog`, `DayMeetingsBlock` con stampa A4 su `PrintSheet`), usati in `/colloqui`
  (docente) e `/segreteria/colloqui` (presidenza e segreteria, con il blocco delle scelte);
  `apps/web/src/components/report-card-receipts.tsx` nel tab Scrutinio della classe (scrutinio
  chiuso: riepilogo, «Consegnata e firmata» con genitore, data e scansione, annullamento,
  foglio di consegna stampabile); `/famiglia/[sid]/pagelle` con «Ho preso visione» e lo stato;
  `/famiglia/[sid]/colloqui` avvisa e non prenota se la scuola usa solo il diario.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Colloqui e pagella tra carta e registro (HYB-10)

La scuola sceglie, con i mattoni di HYB-1, dove si prenota un colloquio (`meetingBooking`: la
famiglia nel registro, il personale per una richiesta sul diario o per telefono, o tutti e due) e
dove vale la presa visione della pagella (`reportCardReceipt`: conferma nel registro, consegna
firmata registrata dalla segreteria, o tutte e due); all'inizio tutte e due. La prenotazione per
conto resta una riga di `meeting_bookings` del genitore, con `booked_by`: così capienza, regole
dei colloqui generali, disdetta, notifica e promemoria restano gli stessi; il docente prenota solo
nei suoi orari, la segreteria in tutti. «Colloquio avvenuto» è una colonna scritta una volta
(`held_at`, guardia nel database), non un atto annullabile: un errore resta e si spiega. La
presa visione nel registro è una riga per persona (ogni genitore può confermare, conta la prima);
la consegna su carta è una tabella per flusso come vuole HYB-1, con il genitore che ha firmato
e la data del foglio, una sola valida per pagella, annullabile con motivo, scansione facoltativa.
Chi ha visto nel registro resta «nel registro» anche se poi la scuola sceglie la sola carta.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-10: colloqui e pagella ibridi. Il docente (nei suoi orari) o la segreteria
  prenotano per un genitore (`guardianId`, notifica e promemoria al genitore, `booked_by`),
  elenco del giorno stampabile con colonna firma (`GET meeting-bookings?date=`), «colloquio
  avvenuto» (`POST meeting-bookings/:id/held`); presa visione della pagella nel registro, consegna
  firmata registrata dalla segreteria (annullabile, scansione `report_card_receipt`), riepilogo
  della classe (`GET scrutinies/:id/report-card-receipts`); scelte della scuola
  `GET/POST /school/family-act-settings` (all'inizio `both`). Migrazione: due tabelle, tre colonne su
  `meeting_bookings`, due su `schools`. Test: dominio +7, db +5 e e2e +12 (con il database).
```

## Aperto, da verificare

- **Da verificare** (norma): la presa visione della pagella dello studente maggiorenne. Qui la
  conferma nel registro la può dare il genitore (se la scuola gli lascia vedere il registro, area
  `record` di FAM-1) o lo studente maggiorenne; su carta firma un genitore o lo studente
  maggiorenne. Se la scuola vuole solo il genitore, o solo lo studente maggiorenne, serve una
  scelta in più nel gruppo `FAMILY_ACTS`.
- **Da verificare**: «colloquio avvenuto» non si annulla (colonna scritta una volta). Se la scuola
  vuole poterlo togliere, diventa una tabella a sé con annullamento e motivo.
- Il riepilogo della classe lo vedono presidenza, segreteria e docenti della classe; la
  consegna su carta la registrano solo presidenza e segreteria (`register.admin`). Il
  coordinatore non registra la consegna: se la scuola consegna le pagelle in classe, da
  aggiungere come scelta.
- Annullare un colloquio prenotato dal personale non manda una notifica al genitore (come oggi
  per tutte le disdette del docente): resta da fare per tutti i colloqui, non solo questi.
- Nessun e2e Playwright della web: le schermate sono nuove pagine/blocchi da provare a mano
  (stampa dell'elenco dei colloqui e del foglio di consegna in anteprima di Chrome).
- `docs/gaps.md`: la riga di HYB-10 va segnata fatta dall'integratore.
