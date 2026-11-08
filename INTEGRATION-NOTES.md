# INTEGRATION-NOTES — HYB-7 (organi collegiali e scrutini: presenze, verbale e tabellone firmati)

Ramo card/hyb-7, costruito sopra card/hyb-1 (unito con un merge: le note di HYB-1
stanno nel suo ramo; questo file le sostituisce per HYB-7). Scheda: `docs/tasks/HYB-7.md`.

## Migrazione necessaria

Sì: sei tabelle nuove, una colonna in `meeting_attendance`, quattro in `schools`, quattro valori
nuovi di `attachment_owner_kind`. Nel ramo c'è solo lo schema Drizzle
(`packages/db/src/schema/collegial-signatures.ts`, `bodies.ts`, `schools.ts`): generare con
`pnpm --filter @registro/db db:generate --name collegial_signatures` e confrontare con lo SQL qui
sotto, poi scrivere a mano la migrazione RLS successiva.

### Schema (quello che `db:generate` dovrebbe produrre)

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'meeting_attendance_sheet';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'meeting_minutes_paper';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'scrutiny_minutes_paper';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'scrutiny_board_paper';--> statement-breakpoint
CREATE TABLE "meeting_minutes_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "meeting_minutes_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_minutes_signatures_user_unique" UNIQUE("minutes_id","user_id"),
	CONSTRAINT "meeting_minutes_signatures_role_unique" UNIQUE("minutes_id","role"),
	CONSTRAINT "meeting_minutes_signatures_role_check" CHECK ("meeting_minutes_signatures"."role" in ('chair', 'secretary'))
);
--> statement-breakpoint
CREATE TABLE "meeting_minutes_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "meeting_minutes_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "scrutiny_minutes_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "scrutiny_minutes_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_minutes_signatures_user_unique" UNIQUE("minutes_id","user_id"),
	CONSTRAINT "scrutiny_minutes_signatures_role_unique" UNIQUE("minutes_id","role"),
	CONSTRAINT "scrutiny_minutes_signatures_role_check" CHECK ("scrutiny_minutes_signatures"."role" in ('chair', 'secretary'))
);
--> statement-breakpoint
CREATE TABLE "scrutiny_minutes_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "scrutiny_minutes_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "scrutiny_board_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "scrutiny_board_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_board_signatures_user_unique" UNIQUE("scrutiny_id","user_id"),
	CONSTRAINT "scrutiny_board_signatures_role_check" CHECK ("scrutiny_board_signatures"."role" in ('chair', 'secretary', 'teacher'))
);
--> statement-breakpoint
CREATE TABLE "scrutiny_board_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "scrutiny_board_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "body_attendance_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "body_minutes_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "scrutiny_board_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "scrutiny_board_teachers_sign" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- for each of the six tables T: school_id → schools, and user_id / recorded_by → users
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."meeting_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."meeting_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."scrutiny_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."scrutiny_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scrutiny_board_signatures_scrutiny_idx" ON "scrutiny_board_signatures" USING btree ("scrutiny_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_minutes_paper_signatures_standing_unique" ON "meeting_minutes_paper_signatures" USING btree ("school_id","minutes_id") WHERE "meeting_minutes_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scrutiny_minutes_paper_signatures_standing_unique" ON "scrutiny_minutes_paper_signatures" USING btree ("school_id","minutes_id") WHERE "scrutiny_minutes_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scrutiny_board_paper_signatures_standing_unique" ON "scrutiny_board_paper_signatures" USING btree ("school_id","scrutiny_id") WHERE "scrutiny_board_paper_signatures"."cancelled_at" is null;
```

### RLS, permessi e guardie (migrazione scritta a mano, subito dopo; modello `0193_substitution_signatures_rls.sql`, `0142_availability_types_rls.sql`)

```sql
-- RLS, grants and guards for collegial acts between paper and register (HYB-7): a signature in
-- the register is written once and never changed; a paper record is written once and only
-- cancelled, with a reason. How an attendance was taken is one more column of meeting_attendance
-- (frozen with the minutes by guard_attendance_open of 0062). The school's choice: four columns
-- of schools.
SELECT registro_enable_tenant_rls('meeting_minutes_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('meeting_minutes_paper_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_minutes_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_minutes_paper_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_board_signatures'::regclass);--> statement-breakpoint
SELECT registro_enable_tenant_rls('scrutiny_board_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_minutes_signatures, scrutiny_minutes_signatures,
  scrutiny_board_signatures TO registro_app;--> statement-breakpoint
GRANT SELECT, INSERT ON meeting_minutes_paper_signatures, scrutiny_minutes_paper_signatures,
  scrutiny_board_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON meeting_minutes_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON scrutiny_minutes_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON scrutiny_board_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON meeting_minutes_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON scrutiny_minutes_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON scrutiny_board_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (source) ON meeting_attendance TO registro_app;--> statement-breakpoint
GRANT UPDATE (body_attendance_channel, body_minutes_channel, scrutiny_board_channel,
  scrutiny_board_teachers_sign) ON schools TO registro_app;
```

Dopo la migrazione: `docker compose up -d`, poi far girare i test che senza database vengono saltati:
`packages/db/src/collegial-signatures.test.ts` (RLS, una firma per ruolo e persona, firma su carta
annullata e non cancellata, chiavi della stessa scuola), `apps/api/src/bodies/hyb-7.e2e.test.ts`
(presenze con un tocco e dal foglio, firma del verbale nel registro e su carta, tabellone firmato
dal consiglio, verbale dello scrutinio), la riga nuova di
`apps/api/src/school-settings/criteria.e2e.test.ts`. Il test e2e crea una riunione fra 20 minuti
per segnarsi presenti «oggi»: non va lanciato a cavallo della mezzanotte italiana.

## Cosa è entrato

- **Scelta della scuola** (`COLLEGIAL_SIGNATURES` in `apps/api/src/school-settings/criteria.ts`,
  `GET/POST /school/collegial-signature-settings`): `attendance`, `minutes` (verbali di riunioni e
  scrutini), `board` (tabellone), ciascuno `register` | `paper` | `both` (iniziale `both`), e
  `boardTeachersSign` (iniziale vero: il tabellone lo firmano tutti i docenti del consiglio).
  Blocco «Presenze e firme degli organi collegiali» in `/segreteria/parametri`.
- **Dominio** `packages/domain/src/collegial-signatures.ts` sopra HYB-1 (`actProgress`,
  `checkPaperRecord`): `minutesSlots`, `boardSlots`, `signaturesProgress`,
  `checkRegisterSignature` (una firma per persona, una per ruolo per presidente e segretario),
  `checkSelfAttendance` (il giorno della riunione, prima della chiusura del verbale, se non già
  registrata), `checkAttendanceRecording` (dal foglio solo con la carta, nel registro solo con il
  registro), `collegialSignaturePolicyOf`, `attendanceSourceOf`. Test: `collegial-signatures.test.ts`.
- **API**, modulo nuovo `apps/api/src/collegial-signatures/`: foglio presenze, «Sono presente»,
  firme e firma su carta (registrata, annullata) di verbale della seduta, verbale dello scrutinio,
  tabellone. La prima firma, nel registro o su carta, mette `approved_at` sul verbale: resta
  bloccato come dopo l'approvazione. `recordAttendance` di `bodies.service.ts` accetta
  `fromSheet` e scrive `source`. Allegati nuovi in `owner-access.ts`. Tutto in `audit_log`
  (`body.attendance_self`, `body.minutes_sign`, `body.minutes_paper_signature(_cancel)`,
  `scrutiny.minutes_sign`, `scrutiny.minutes_paper_signature(_cancel)`, `scrutiny.board_sign`,
  `scrutiny.board_paper_signature(_cancel)`).
- **Web**: `apps/web/src/components/collegial-signatures.tsx` (`CollegialSignaturesPanel`: firme con
  «Firma come presidente/segretario», «Firmato su carta» con data e scansione, annulla con motivo,
  «Stampa con le firme» con `PrintSheet` di HYB-1; `usePrintOnly` e `PrintPortal` per stampare un
  solo foglio quando la pagina ne ha più d'uno); `organi/sedute/[id]`: «Sono presente», foglio
  presenze A4 (firma ingresso e uscita, chi si è già segnato nel registro), presenze «dal foglio
  presenze firmato», scansione, firme del verbale; `classi/[id]/scrutinio`: firme del tabellone
  dopo la chiusura (la stampa del tabellone ora ha la tabella delle firme, con quelle già date) e
  del verbale dello scrutinio. «Approva il verbale» resta solo se la scuola firma su carta (la
  rotta `…/approve` resta com'è per gli altri client).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Organi collegiali e scrutini tra carta e registro: la prima firma chiude il verbale (HYB-7)

Presenze delle riunioni, verbali (di seduta e di scrutinio) e tabellone seguono la regola dei flussi
ibridi (HYB-1): la scuola sceglie per ciascuno registro, carta o entrambi (all'inizio entrambi), e se
il tabellone lo firmano tutti i docenti del consiglio (all'inizio sì). Nel registro ogni convocato si
segna presente con un tocco il giorno della riunione; il segretario registra le presenze dal foglio
firmato, e la riga dice come è stata presa (`source`). Verbale e tabellone si firmano nel registro
(presidente e segretario; per il tabellone anche ogni docente per sé) oppure la segreteria registra
«firmato su carta» con la data del foglio, annullabile con motivo e con la scansione allegata. La
prima firma, in un modo o nell'altro, approva il verbale: da lì è bloccato come prima dopo
l'approvazione, e annullare la firma su carta non lo riapre (un atto non si riapre). Le firme nel
registro sono tabelle a parte, solo in aggiunta, una per atto (riunione, scrutinio, tabellone),
come le firme su carta di HYB-1. La rotta di approvazione resta per compatibilità; la webapp la
mostra solo a chi firma su carta.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-7: organi collegiali e scrutini tra carta e registro: scelta della scuola
  (`GET/POST school/collegial-signature-settings`, blocco in Parametri), «Sono presente» con un tocco e foglio
  presenze stampabile, presenze dal foglio firmato (`meeting_attendance.source`), firme di presidente
  e segretario sui verbali e del consiglio sul tabellone, nel registro o «firmato su carta» con data
  e scansione; la prima firma chiude il verbale. Sei tabelle nuove + colonne in `schools` e
  `meeting_attendance` (SQL in INTEGRATION-NOTES). Test: dominio +11, web +2, db +5 ed e2e +5
  (saltati senza database). Aperto: firma con SPID/CIE o firma digitale qualificata; DEL-2.
```

## Aperto, da verificare

- **Da verificare (legale)**: se una firma «con un tocco» nel registro (utente autenticato, ora,
  `audit_log`) basti per verbali e tabellone o serva una firma elettronica qualificata/avanzata
  (CAD art. 20-21; per il tabellone dello scrutinio la prassi è la firma autografa di tutto il
  consiglio). Per questo l'iniziale è `both` e la carta resta sempre disponibile; la scelta è della
  scuola. Se serve una firma qualificata, è un'altra scheda (firma remota o con SPID/CIE).
- **Da verificare (scuola)**: chi firma come segretario quando l'organo non ha un segretario
  nominato: oggi un qualunque convocato con un account, diverso da chi ha firmato come presidente
  (per lo scrutinio: un docente della classe). Se le scuole vogliono il verbalizzante scelto in
  seduta, serve un campo «segretario della seduta» sulla riunione (scheda nuova).
- **Da verificare (scuola)**: ci si segna presenti solo il giorno della riunione (nel fuso italiano)
  e prima della chiusura del verbale; non è un parametro. Se una scuola vuole anche le assenze
  giustificate segnate da sé o un orario d'apertura, diventa un gruppo dei parametri.
- Chi registra «firmato su carta»: per la seduta chi tiene il verbale (`requireBodyRole … 'minutes'`:
  presidente, segretario, segreteria/presidenza); per lo scrutinio chi presiede il consiglio o la
  segreteria/presidenza (`requireCouncilChair`). La scheda dice «la segreteria»: è compresa.
- L'errore `rule_violated` di `POST body-meetings/:id/attendance` dopo l'approvazione (dal trigger)
  è lasciato com'è per non cambiare un codice d'errore; «Sono presente» risponde invece
  `minutes_approved`.
- DEL-2 (presenze per punto) è saltato (`describe.skip`) nel suo e2e: quando arriva, decide se la
  presenza per punto usa anche lei `source`.
- Il valore iniziale `both` lascia anche «Approva il verbale» nascosto nella web (si firma); chi
  vuole il vecchio tocco solo-presidente sceglie «Solo su carta» o usa la rotta `…/approve`.
- Gli e2e Playwright (`apps/web/e2e/`) non sono stati aggiunti: provare a mano la stampa del foglio
  presenze, del verbale con le firme e del tabellone (anteprima di Chrome).
- `docs/gaps.md`: la riga di HYB-7 va aggiunta/segnata fatta dall'integratore.
