# PERS-10 — note per l'integrazione

Ramo card/pers-10, partito da `main` (f04731d) **senza** PERS-9 (ramo card/pers-9, non ancora
unito). Nessuna migrazione generata: lo schema Drizzle è in `packages/db/src/schema/mad.ts` (tabelle
nuove) e `packages/db/src/schema/schools.ts` (colonne `mad_*`). Servono due migrazioni, con i numeri
dopo l'ultima di `main` al momento dell'unione (oggi 0193): la prima con `drizzle-kit generate`,
da confrontare con lo SQL qui sotto; la seconda (RLS, grant, funzioni del worker, trigger) a mano.

## Convivenza con PERS-9

- Nessun file in comune con PERS-9 tranne file condivisi: `apps/api/src/app.module.ts`,
  `apps/api/src/worker.ts`, `apps/api/src/school-settings/criteria.ts` e il suo controller,
  `apps/api/src/common/vocabulary.test.ts`, `apps/web/src/components/shell.tsx`,
  `apps/web/src/lib/format.ts`, `packages/*/src/index.ts`, `packages/db/src/schema/schools.ts`,
  `packages/domain/src/ids.ts`, `packages/contracts/src/common.ts`, `docs/api.md`,
  `docs/data-model.md`. I conflitti sono di sole aggiunte vicine: tenere tutte e due.
- I file di questo ramo nella cartella `apps/api/src/staff-hiring/` hanno nomi propri
  (`mad*.ts`), quindi non si scontrano con `staff-hiring.*` di PERS-9.
- Prefissi nuovi: `mad` (`madApplication`), `mdc` (`madConvocation`), `mdm` (`madMail`); PERS-9
  usa `hre`, `hpo`, `hpc`, `hcv`: nessuna collisione.
- `normalizeMadPost` (dominio) legge i codici come `normalizeRanking` di PERS-9 (stessa regola);
  dopo l'unione si può far chiamare l'una all'altra.
- `apps/web/src/lib/format.ts`: PERS-9 aggiunge `CONVOCATION_*_LABELS`; qui ci sono `MAD_*_LABELS`.
- Il mailer del worker: PERS-9 aggiunge `smtpOf` e `convocationMailerOf` in `worker.ts`; qui
  `madMailerOf` sta in `apps/api/src/worker/mad.ts`. Dopo l'unione si può usare `smtpOf` in tutti
  e due.

## SQL: tabelle e colonne (es. `0194_mad.sql`)

```sql
CREATE TABLE "mad_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"family_name" text NOT NULL,
	"given_name" text NOT NULL,
	"tax_code" text NOT NULL,
	"birth_date" date,
	"email" text NOT NULL,
	"phone" text,
	"posts" text[] NOT NULL,
	"qualifications" text NOT NULL,
	"experience" text,
	"declaration_text" text NOT NULL,
	"privacy_notice_text" text NOT NULL,
	"upload_key_hash" text NOT NULL,
	"confirm_by" timestamp with time zone NOT NULL,
	"confirm_token_hash" text,
	"confirmed_at" timestamp with time zone,
	"protocol_entry_id" text,
	"retain_until" date,
	"superseded_at" timestamp with time zone,
	"cv_filename" text,
	"cv_content_type" text,
	"cv_size_bytes" integer,
	"cv_sha256" text,
	"cv_storage_key" text,
	"erased_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "mad_applications_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_applications_confirmed_check" CHECK (("mad_applications"."confirmed_at" is null) = ("mad_applications"."protocol_entry_id" is null) and ("mad_applications"."confirmed_at" is null) = ("mad_applications"."retain_until" is null)),
	CONSTRAINT "mad_applications_person_check" CHECK ("mad_applications"."erased_at" is not null or (btrim("mad_applications"."family_name") <> '' and btrim("mad_applications"."given_name") <> '' and "mad_applications"."tax_code" <> '' and "mad_applications"."email" <> '')),
	CONSTRAINT "mad_applications_posts_check" CHECK (cardinality("mad_applications"."posts") between 1 and 20),
	CONSTRAINT "mad_applications_cv_check" CHECK (("mad_applications"."cv_storage_key" is null) = ("mad_applications"."cv_sha256" is null) and ("mad_applications"."cv_sha256" is null or "mad_applications"."cv_sha256" ~ '^[0-9a-f]{64}$'))
);
--> statement-breakpoint
CREATE TABLE "mad_convocations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"application_id" text NOT NULL,
	"post" text NOT NULL,
	"employment_kind" "employment_kind" NOT NULL,
	"weekly_minutes" smallint NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"respond_by" timestamp with time zone NOT NULL,
	"convoked_by" text NOT NULL,
	"answer" text,
	"answered_at" timestamp with time zone,
	"answered_by" text,
	"answer_note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "mad_convocations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_convocations_dates_check" CHECK ("mad_convocations"."ends_on" >= "mad_convocations"."starts_on"),
	CONSTRAINT "mad_convocations_minutes_check" CHECK ("mad_convocations"."weekly_minutes" between 60 and 3000),
	CONSTRAINT "mad_convocations_answer_check" CHECK (("mad_convocations"."answer" is null and "mad_convocations"."answered_at" is null) or ("mad_convocations"."answer" in ('accepted', 'refused') and "mad_convocations"."answered_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "mad_mails" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"application_id" text NOT NULL,
	"convocation_id" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "mad_mails_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "mad_mails_kind_check" CHECK ("mad_mails"."kind" in ('confirmation', 'receipt', 'convocation')),
	CONSTRAINT "mad_mails_status_check" CHECK ("mad_mails"."status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "mad_mails_convocation_check" CHECK (("mad_mails"."kind" = 'convocation') = ("mad_mails"."convocation_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_open" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_retention_months" smallint DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_confirm_hours" smallint DEFAULT 48 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_response_hours" smallint DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_curriculum_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_phone_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_birth_date_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_order" text DEFAULT 'received' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_privacy_notice" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_declaration" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_protocol_class_code" text DEFAULT 'VII.1' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "mad_registrar_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_mad_check" CHECK ("schools"."mad_retention_months" between 1 and 120 and "schools"."mad_confirm_hours" between 1 and 720 and "schools"."mad_response_hours" between 1 and 720 and "schools"."mad_order" in ('received', 'family_name'));--> statement-breakpoint
ALTER TABLE "mad_applications" ADD CONSTRAINT "mad_applications_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_applications" ADD CONSTRAINT "mad_applications_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_convoked_by_users_id_fk" FOREIGN KEY ("convoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_answered_by_users_id_fk" FOREIGN KEY ("answered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_convocations" ADD CONSTRAINT "mad_convocations_application_fk" FOREIGN KEY ("school_id","application_id") REFERENCES "public"."mad_applications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_application_fk" FOREIGN KEY ("school_id","application_id") REFERENCES "public"."mad_applications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mad_mails" ADD CONSTRAINT "mad_mails_convocation_fk" FOREIGN KEY ("school_id","convocation_id") REFERENCES "public"."mad_convocations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mad_applications_tax_code_idx" ON "mad_applications" USING btree ("tax_code");--> statement-breakpoint
CREATE INDEX "mad_applications_posts_idx" ON "mad_applications" USING gin ("posts");--> statement-breakpoint
CREATE INDEX "mad_convocations_application_idx" ON "mad_convocations" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "mad_mails_pending_idx" ON "mad_mails" USING btree ("status") WHERE "mad_mails"."status" = 'pending';
```

`schools.mad_registrar_id` non ha chiave esterna nello schema Drizzle (`schools.ts` non importa
`users`); se si vuole, aggiungerla a mano:
`ALTER TABLE "schools" ADD CONSTRAINT "schools_mad_registrar_fk" FOREIGN KEY ("mad_registrar_id") REFERENCES "public"."users"("id");`
L'API controlla comunque che sia una persona della scuola con `protocol.register`.

## SQL: RLS, grant, funzioni del worker, trigger (es. `0195_mad_rls.sql`)

```sql
-- Messe a disposizione (PERS-10), tables of 0194. Offers are written by the public form as the
-- system, confirmed once, erased in place by the worker (personal columns emptied, the row and
-- its protocol entry stay), annulled with a reason, never deleted. Convocations answered once.
SELECT registro_enable_tenant_rls(t::regclass) FROM unnest(ARRAY[
  'mad_applications', 'mad_convocations', 'mad_mails'
]) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON mad_applications, mad_convocations, mad_mails TO registro_app;--> statement-breakpoint
GRANT UPDATE (family_name, given_name, tax_code, birth_date, email, phone, qualifications, experience, upload_key_hash, confirm_token_hash, confirmed_at, protocol_entry_id, retain_until, superseded_at, cv_filename, cv_content_type, cv_size_bytes, cv_sha256, cv_storage_key, erased_at, cancelled_at, cancelled_by, cancellation_reason) ON mad_applications TO registro_app;--> statement-breakpoint
GRANT UPDATE (answer, answered_at, answered_by, answer_note, cancelled_at, cancelled_by, cancellation_reason) ON mad_convocations TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, attempts, sent_at) ON mad_mails TO registro_app;--> statement-breakpoint
GRANT UPDATE (mad_open, mad_retention_months, mad_confirm_hours, mad_response_hours, mad_curriculum_required, mad_phone_required, mad_birth_date_required, mad_order, mad_privacy_notice, mad_declaration, mad_protocol_class_code, mad_registrar_id) ON schools TO registro_app;--> statement-breakpoint
-- Cancelled once, never un-cancelled: the same trigger as the other acts.
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON mad_applications FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON mad_convocations FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
-- The person's data are written by the form and changed only to erase them; an erased offer
-- changes no more; a confirmation is written once.
CREATE FUNCTION registro_guard_mad_application() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.erased_at IS NOT NULL THEN
    RAISE EXCEPTION 'mad application erased';
  END IF;
  IF NEW.erased_at IS NULL AND (NEW.family_name IS DISTINCT FROM OLD.family_name
      OR NEW.given_name IS DISTINCT FROM OLD.given_name
      OR NEW.tax_code IS DISTINCT FROM OLD.tax_code
      OR NEW.birth_date IS DISTINCT FROM OLD.birth_date
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.phone IS DISTINCT FROM OLD.phone
      OR NEW.qualifications IS DISTINCT FROM OLD.qualifications
      OR NEW.experience IS DISTINCT FROM OLD.experience
      OR NEW.upload_key_hash IS DISTINCT FROM OLD.upload_key_hash) THEN
    RAISE EXCEPTION 'mad personal data are changed only to erase them';
  END IF;
  IF OLD.confirmed_at IS NOT NULL AND (NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at
      OR NEW.protocol_entry_id IS DISTINCT FROM OLD.protocol_entry_id
      OR NEW.retain_until IS DISTINCT FROM OLD.retain_until) THEN
    RAISE EXCEPTION 'mad application already confirmed';
  END IF;
  IF OLD.cv_storage_key IS NOT NULL AND NEW.erased_at IS NULL
      AND NEW.cv_storage_key IS DISTINCT FROM OLD.cv_storage_key THEN
    RAISE EXCEPTION 'mad curriculum already attached';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_mad_application BEFORE UPDATE ON mad_applications
FOR EACH ROW EXECUTE FUNCTION registro_guard_mad_application();--> statement-breakpoint
CREATE FUNCTION registro_mad_answer_once() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.answer IS NOT NULL AND (NEW.answer IS DISTINCT FROM OLD.answer
      OR NEW.answered_at IS DISTINCT FROM OLD.answered_at
      OR NEW.answered_by IS DISTINCT FROM OLD.answered_by
      OR NEW.answer_note IS DISTINCT FROM OLD.answer_note) THEN
    RAISE EXCEPTION 'mad convocation already answered';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER mad_answer_once BEFORE UPDATE ON mad_convocations
FOR EACH ROW EXECUTE FUNCTION registro_mad_answer_once();--> statement-breakpoint
-- The worker sees one school at a time (RLS): these say which schools to open. Only ids.
CREATE FUNCTION registro_schools_with_pending_mad_mails()
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT m.school_id FROM mad_mails m WHERE m.status = 'pending'
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_pending_mad_mails() FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_pending_mad_mails() TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_schools_with_mad_due(p_now timestamptz, p_today date)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT a.school_id FROM mad_applications a
  WHERE a.erased_at IS NULL
    AND ((a.confirmed_at IS NULL AND a.confirm_by < p_now) OR a.retain_until < p_today)
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_mad_due(timestamptz, date) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_mad_due(timestamptz, date) TO registro_app;
```

Note sullo SQL:
- `registro_guard_cancellation` è la funzione delle altre migrazioni (es. `0003_core_rls.sql`):
  controllare il nome esatto prima di scrivere la migrazione.
- I messaggi dei trigger (`mad application erased`, `mad personal data are changed only to erase
  them`) sono quelli che cerca `packages/db/src/mad.test.ts` (`/mad application erased/`,
  `/mad personal data/`).
- Il test di `packages/db/src/core-model.test.ts` vuole RLS su ogni tabella con `school_id`: le
  tre tabelle nuove l'hanno con `registro_enable_tenant_rls`.

## Da provare con il database

- `pnpm --filter @registro/db test` (`packages/db/src/mad.test.ts`) e
  `pnpm --filter @registro/api test` (`apps/api/src/staff-hiring/mad.e2e.test.ts`): scritti ma mai eseguiti
  (niente database in questo ramo). Il secondo prova CORS del modulo dal sito della scuola,
  campo nascosto, chiave del curriculum, conferma con protocollo (due volte la stessa ricevuta),
  ricerca per classe di concorso, isolamento fra scuole, convocazione e risposta una volta,
  sostituzione della MAD precedente e cancellazione dei dati dopo il periodo.
- In sviluppo (`NOTIFY_TRANSPORT=log`) il worker scrive solo l'oggetto delle email, non il
  collegamento con il token: per provare a mano la conferma serve SMTP (Mailpit) o leggere il token
  da un test. Valutare se stampare il collegamento solo in sviluppo.

## Voce per `docs/decisions.md` (8/11/2026)

```markdown
### 2026-11-08 — Messe a disposizione: modulo pubblico, conferma dall'email, cancellazione sul posto (PERS-10)

Chi non è in graduatoria offre la disponibilità da `/scuole/<codice>/mad`, senza accesso. Le
scritture del modulo sono del sistema (`actorKind: 'system'`, nessun autore) sotto le policy della
scuola trovata con `registro_public_school`; il CORS delle rotte `/public/schools/:codice/mad`
ammette anche POST, sempre senza credenziali, perché il modulo può stare sul sito della scuola.
Contro i robot: il limite per indirizzo delle pagine pubbliche, un campo nascosto, al più tre MAD da
confermare per email. Il browser tiene una chiave per allegare il curriculum (una volta, PDF/DOCX/
ODT, controllato dall'antivirus); il token di conferma lo crea il worker quando manda l'email e se
ne conserva solo l'impronta. La conferma registra un protocollo in entrata riservato nella classe
del titolario scelta dalla scuola (VII.1 all'inizio), a nome della persona che la scuola indica o
del dirigente in carica, perché `protocol_entries.registered_by` vuole un utente; una nuova MAD
confermata della stessa persona sostituisce la precedente. Le scelte sono della scuola
(GET/POST school/mad-settings): modulo chiuso finché la presidenza non lo apre, 12 mesi di conservazione,
48 ore per confermare, 24 per rispondere a una convocazione, curriculum e data di nascita
obbligatori, telefono facoltativo, ordine di arrivo, informativa e dichiarazione proposte dal
registro. Scaduto il periodo (o mai confermata) il worker svuota i dati personali sul posto
(`erased_at`): restano la riga con le classi di concorso e il protocollo, e `audit_log` non contiene
mai i dati della persona. La regola «mai cancellare un atto» vale per il protocollo; la MAD come
dato personale segue la limitazione della conservazione (GDPR art. 5, par. 1, lett. e).
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — PERS-10: messe a disposizione da un modulo pubblico (`/scuole/<codice>/mad`): dati, classi di concorso o profili, titoli, curriculum, conferma dall'email con il numero di protocollo (riservato); la segreteria del personale le cerca per classe di concorso in `/segreteria/mad`, le convoca per email e registra le risposte; la scuola sceglie apertura, conservazione, campi, ordine, informativa, dichiarazione e protocollo (GET/POST school/mad-settings); il worker manda le email e cancella i dati scaduti. Test: dominio 12 nuovi; db (`packages/db/src/mad.test.ts`) ed e2e API (`apps/api/src/staff-hiring/mad.e2e.test.ts`) scritti, da eseguire con il database. Migrazione da generare (SQL in `INTEGRATION-NOTES.md`). Aperti: collegare l'accettazione al contratto di PERS-9; i byte del curriculum restano nello storage dopo la cancellazione.
```

## Da verificare / aperto

- **Da verificare (DPO)**: periodo di conservazione (12 mesi è solo il valore iniziale), campi
  obbligatori (data di nascita sì, telefono no all'inizio), testo dell'informativa proposta
  (`DEFAULT_MAD_PRIVACY_NOTICE` in `packages/domain/src/mad.ts`) e basi giuridiche citate.
- **Da verificare (norma)**: il testo della dichiarazione proposta (`DEFAULT_MAD_DECLARATION`:
  non essere in graduatorie per gli stessi insegnamenti, una sola provincia) rispetto alle regole
  in vigore sulle MAD; la scuola lo può riscrivere.
- **Da verificare (protocollo)**: che la registrazione automatica a nome del dirigente in carica
  (o della persona scelta) vada bene per il manuale di gestione documentale della scuola; in
  alternativa servirebbe un `registered_by` di sistema in `protocol_entries` (scelta per l'umano).
- **Aperto**: lo storage non sa cancellare (`FileStorage` scrive una volta, mai cancella): alla
  cancellazione la riga perde la chiave e il curriculum non si raggiunge più, ma i byte restano.
  Serve una decisione (un `delete` nello storage, o la cifratura per MAD con chiave da buttare).
- **Aperto**: l'accettazione di una convocazione da MAD registra solo la risposta; con PERS-9
  unito, collegarla allo stesso flusso dell'accettazione da graduatoria (account con invito,
  contratto nel fascicolo, protocollo, cattedra) e mostrare le MAD dal posto «graduatoria
  esaurita» di `/segreteria/convocazioni`.
- **Aperto**: una scheda e2e Playwright per il modulo pubblico (`apps/web/e2e/`) con
  `expectAccessible(page)`.
