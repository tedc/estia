# PERS-9 — note per l'integrazione

Ramo card/pers-9. Nessuna migrazione generata: lo schema Drizzle è in
`packages/db/src/schema/staff-hiring.ts` e `packages/db/src/schema/schools.ts`. Servono due
migrazioni (numeri dopo l'ultima di `main`, oggi 0181): generare la prima con `drizzle-kit generate`
e confrontarla con lo SQL qui sotto; la seconda (RLS, grant, funzione, trigger) è scritta a mano.

## SQL: tabelle e colonne (es. `0182_staff_hiring.sql`)

```sql
CREATE TABLE "hiring_ranking_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ranking" text NOT NULL,
	"band" smallint NOT NULL,
	"position" integer NOT NULL,
	"score" numeric(7, 2),
	"family_name" text NOT NULL,
	"given_name" text NOT NULL,
	"tax_code" text NOT NULL,
	"email" text NOT NULL,
	"imported_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_ranking_entries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_ranking_entries_band_check" CHECK ("hiring_ranking_entries"."band" between 1 and 3),
	CONSTRAINT "hiring_ranking_entries_position_check" CHECK ("hiring_ranking_entries"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "hiring_posts" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ranking" text NOT NULL,
	"role" text NOT NULL,
	"employment_kind" "employment_kind" NOT NULL,
	"weekly_minutes" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"campus_id" text,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_posts_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_posts_role_check" CHECK ("hiring_posts"."role" in ('teacher', 'technical_assistant', 'school_assistant', 'admin_assistant_students', 'admin_assistant_staff')),
	CONSTRAINT "hiring_posts_dates_check" CHECK ("hiring_posts"."ends_on" >= "hiring_posts"."starts_on"),
	CONSTRAINT "hiring_posts_weekly_minutes_check" CHECK ("hiring_posts"."weekly_minutes" between 60 and 3000)
);
--> statement-breakpoint
CREATE TABLE "hiring_post_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"post_id" text NOT NULL,
	"class_group_id" text NOT NULL,
	"subject_id" text NOT NULL,
	CONSTRAINT "hiring_post_classes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_post_classes_unique" UNIQUE("post_id","class_group_id","subject_id")
);
--> statement-breakpoint
CREATE TABLE "hiring_convocations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"post_id" text NOT NULL,
	"entry_id" text NOT NULL,
	"respond_by" timestamp with time zone NOT NULL,
	"convoked_by" text NOT NULL,
	"mail_status" text DEFAULT 'pending' NOT NULL,
	"mail_attempts" smallint DEFAULT 0 NOT NULL,
	"mail_sent_at" timestamp with time zone,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"answer_note" text,
	"user_id" text,
	"contract_id" text,
	"protocol_entry_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "hiring_convocations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "hiring_convocations_unique" UNIQUE("post_id","entry_id"),
	CONSTRAINT "hiring_convocations_mail_check" CHECK ("hiring_convocations"."mail_status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "hiring_convocations_answer_check" CHECK (("hiring_convocations"."answer" is null and "hiring_convocations"."answered_at" is null) or ("hiring_convocations"."answer" in ('accepted', 'refused') and "hiring_convocations"."answered_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_convoke_count" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_response_hours" smallint DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_exclude_refusals" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_offer_to_employed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "hiring_contact_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_hiring_check" CHECK ("schools"."hiring_convoke_count" between 1 and 20 and "schools"."hiring_response_hours" between 1 and 168 and length("schools"."hiring_contact_note") <= 500);--> statement-breakpoint
ALTER TABLE "hiring_ranking_entries" ADD CONSTRAINT "hiring_ranking_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_ranking_entries" ADD CONSTRAINT "hiring_ranking_entries_imported_by_users_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_posts" ADD CONSTRAINT "hiring_posts_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_post_fk" FOREIGN KEY ("school_id","post_id") REFERENCES "public"."hiring_posts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_class_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_post_classes" ADD CONSTRAINT "hiring_post_classes_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_convoked_by_users_id_fk" FOREIGN KEY ("convoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_post_fk" FOREIGN KEY ("school_id","post_id") REFERENCES "public"."hiring_posts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_entry_fk" FOREIGN KEY ("school_id","entry_id") REFERENCES "public"."hiring_ranking_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_contract_fk" FOREIGN KEY ("school_id","contract_id") REFERENCES "public"."staff_contracts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_convocations" ADD CONSTRAINT "hiring_convocations_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "hiring_ranking_entries_place_unique" ON "hiring_ranking_entries" USING btree ("school_id","ranking","band","position") WHERE "hiring_ranking_entries"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "hiring_ranking_entries_tax_code_idx" ON "hiring_ranking_entries" USING btree ("tax_code");--> statement-breakpoint
CREATE INDEX "hiring_convocations_mail_idx" ON "hiring_convocations" USING btree ("mail_status") WHERE "hiring_convocations"."mail_status" = 'pending';
```

## SQL: RLS, grant, funzione del worker, trigger (es. `0183_staff_hiring_rls.sql`)

```sql
-- Graduatorie d'istituto and convocations of substitutes (PERS-9), tables of 0182. Entries,
-- posts and convocations are cancelled with a reason, never deleted; the classes of a post are
-- insert only; an answer is written once (trigger).
SELECT registro_enable_tenant_rls(t::regclass) FROM unnest(ARRAY[
  'hiring_ranking_entries', 'hiring_posts', 'hiring_post_classes', 'hiring_convocations'
]) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON hiring_ranking_entries, hiring_posts, hiring_post_classes, hiring_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON hiring_ranking_entries, hiring_posts TO registro_app;--> statement-breakpoint
GRANT UPDATE (mail_status, mail_attempts, mail_sent_at, answer, answered_at, answered_by, answer_note, user_id, contract_id, protocol_entry_id, cancelled_at, cancelled_by, cancellation_reason) ON hiring_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (hiring_convoke_count, hiring_response_hours, hiring_exclude_refusals, hiring_offer_to_employed, hiring_contact_note) ON schools TO registro_app;--> statement-breakpoint
-- Cancelled once, never un-cancelled: the same trigger as the other acts (0132).
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_ranking_entries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_posts FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON hiring_convocations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE FUNCTION registro_hiring_answer_once() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.answer IS NOT NULL AND (NEW.answer IS DISTINCT FROM OLD.answer
      OR NEW.answered_at IS DISTINCT FROM OLD.answered_at
      OR NEW.answered_by IS DISTINCT FROM OLD.answered_by
      OR NEW.user_id IS DISTINCT FROM OLD.user_id
      OR NEW.contract_id IS DISTINCT FROM OLD.contract_id
      OR NEW.protocol_entry_id IS DISTINCT FROM OLD.protocol_entry_id) THEN
    RAISE EXCEPTION 'hiring convocation already answered';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER hiring_convocations_answer_once BEFORE UPDATE ON hiring_convocations
  FOR EACH ROW EXECUTE FUNCTION registro_hiring_answer_once();--> statement-breakpoint
-- The schools with convocation e-mails to send, for the worker (like 0111): only ids.
CREATE FUNCTION registro_schools_with_pending_convocations()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT c.school_id FROM hiring_convocations c
  WHERE c.mail_status = 'pending' AND c.cancelled_at IS NULL
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_pending_convocations() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_pending_convocations() TO registro_app;
```

`SELECT ... FOR UPDATE OF hiring_convocations` nel worker richiede il grant UPDATE su almeno una
colonna: c'è.

## Test da lanciare con i database

- `packages/db/src/staff-hiring.test.ts` (RLS, vincoli, risposta una volta: si aspetta il
  messaggio `already answered` del trigger qui sopra).
- `apps/api/src/staff-hiring/staff-hiring.e2e.test.ts` (importazione, convocazione in ordine,
  rinuncia, accettazione con contratto, invito, cattedra e protocollo; regole della scuola; email
  del worker senza il motivo del posto).
- `apps/api/src/school-settings/criteria.e2e.test.ts` (gruppo `hiring-settings`).
- `apps/web/e2e/admin.e2e.ts` › «convocazioni» (Playwright con la scuola di prova).

## Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Graduatorie d'istituto e convocazioni dei supplenti (PERS-9)

La segreteria del personale (`staff.admin`) importa le graduatorie d'istituto da un file
(`graduatoria;fascia;posizione;cognome;nome;codice_fiscale;email`, `punteggio` facoltativo) con
anteprima, tutto o niente: una graduatoria del file sostituisce quella che la scuola aveva (le
righe vecchie si annullano, non si cancellano; le convocazioni passate restano). Apre un posto
(graduatoria, ruolo, tipo di supplenza, ore, dal–al, motivo, plesso, cattedra) e convoca i primi
aspiranti in ordine di fascia e posizione; il worker manda a ciascuno un'email con il posto e la
scadenza, mai il motivo (può nominare l'assente e la sua salute). Le risposte arrivano per email,
PEC o telefono e la segreteria le registra una volta; l'accettazione, nella stessa transazione,
crea o ritrova l'account (prima per codice fiscale, poi per email) con il ruolo dal primo
all'ultimo giorno del posto, l'invito a scegliere la password se non ne ha, la riga di
`staff_contracts`, la registrazione di protocollo in uscita riservata alla persona (VII.1, nel
fascicolo personale se aperto) e le cattedre (`teachings` dal–al). Scelte della scuola
(`GET`/`POST /school/hiring-settings`, presidenza): quanti aspiranti insieme (1), ore per rispondere (24), se
chi ha rinunciato non è riconvocato dalla stessa graduatoria nell'anno (sì), se si convoca anche
chi ha già un posto della scuola negli stessi giorni (no), che cosa dice l'email su come
rispondere. Un'accettazione dopo la scadenza è rifiutata; una rinuncia si registra anche dopo.
Da verificare: il formato dei file del SIDI e le regole di scorrimento (vedi INTEGRATION-NOTES).
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — feat: PERS-9 graduatorie d'istituto e convocazioni dei supplenti: `hiring_ranking_entries`, `hiring_posts`, `hiring_post_classes`, `hiring_convocations` con RLS (0182-0183), colonne `schools.hiring_*` e gruppo `GET`/`POST /school/hiring-settings`; modulo `apps/api/src/staff-hiring` (importazione con anteprima, posti, convocazione in ordine con le regole della scuola, risposte; l'accettazione crea account con invito, contratto, protocollo VII.1 e cattedra), email delle convocazioni dal worker (`registro_schools_with_pending_convocations()`), schermata `/segreteria/convocazioni`. Test: dominio 10, db 4, API e2e 4 + 1, web e2e 1 (con i database da lanciare). Resta: formato SIDI, completamenti, ripresa delle rinunce da verificare.
```

## Da verificare

- **Formato dei file del SIDI.** Le graduatorie d'istituto scaricabili dal SIDI non sono state
  viste: il file atteso è quello qui sopra (CSV o Excel con quelle intestazioni). Se il SIDI ha un
  tracciato fisso, serve un lettore in `packages/domain/src/staff-hiring.ts` che lo traduca in
  `RankingRow` (scheda nuova).
- **Regole di scorrimento.** L'ordine fascia → posizione è fisso nel codice (è la regola delle
  graduatorie); da confermare con un DSGA (ADM-1). Le precedenze (L. 104/1992, riserve) non ci
  sono: con i punteggi a pari posizione decide la posizione del file.
- **Rinunce.** Con `hiring_exclude_refusals` (sì all'inizio) chi ha rinunciato a un posto della
  stessa graduatoria nell'anno scolastico del posto (o negli ultimi 12 mesi se l'anno non c'è) non
  è riconvocato. Le conseguenze di legge della rinuncia (perdita delle supplenze per l'anno, OM
  sulle supplenze) e la differenza fra rinuncia e mancata risposta vanno verificate; la mancata
  risposta oggi non esclude nessuno.
- **Completamenti.** Con `hiring_offer_to_employed` (no all'inizio) chi ha già un posto accettato
  della scuola su giorni che si sovrappongono è saltato; il completamento d'orario vero (somma
  delle ore, fino a 18) non è calcolato.
- **Scadenza.** Un'accettazione dopo la scadenza è rifiutata (422 `deadline_passed`): se una
  scuola vuole accettarla, si ritira la convocazione e si riconvoca? Oggi no: la stessa persona
  non si riconvoca per lo stesso posto. Possibile scelta della scuola in futuro.
- **Ruolo nell'API.** `prepareHiredMember` in `PeopleService` dà solo i ruoli di `HIRING_ROLES`
  e vuole `staff.admin`, così l'assistente amministrativo del personale può assumere senza
  `register.admin`. Da confermare.
- **Contratto e protocollo.** La registrazione di protocollo non ha il documento del contratto
  (si può allegare dopo dal protocollo); la firma del contratto è fuori dal registro.
- **Membership.** Se la persona ha già il ruolo nella scuola, la membership esistente non cambia
  (niente date nuove).
```
