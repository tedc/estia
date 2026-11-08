# INTEGRATION-NOTES — TXT-3 (comodato d'uso dei libri e contributi)

Branch card/txt-3. Nessun database toccato: lo schema Drizzle è aggiornato
(`packages/db/src/schema/textbook-loans.ts`, `enums.ts`, `schools.ts`), le migrazioni vanno
generate dall'integratore (`pnpm --filter @registro/db db:generate`, poi rivedere l'SQL e aggiungere
il file `_rls.sql` scritto a mano). I numeri qui sotto presumono che l'ultima migrazione sia 0191.

## 1. Migrazione 0192 — tabelle, tipi, colonne di `schools`

`db:generate` dovrebbe produrre un SQL equivalente a questo (controllare nomi e ordine):

```sql
CREATE TYPE "public"."textbook_copy_condition" AS ENUM('new', 'good', 'worn', 'damaged', 'lost');--> statement-breakpoint
CREATE TYPE "public"."textbook_loan_request_status" AS ENUM('submitted', 'granted', 'refused');--> statement-breakpoint
CREATE TYPE "public"."textbook_aid_kind" AS ENUM('contribution', 'voucher');--> statement-breakpoint
CREATE TABLE "textbook_copies" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"isbn" text NOT NULL,
	"title" text NOT NULL,
	"inventory_number" text NOT NULL,
	"condition" "textbook_copy_condition" DEFAULT 'good' NOT NULL,
	"notes" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_copies_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_copies_isbn_check" CHECK ("textbook_copies"."isbn" ~ '^97[89][0-9]{10}$'),
	CONSTRAINT "textbook_copies_inventory_check" CHECK (btrim("textbook_copies"."inventory_number") <> '')
);--> statement-breakpoint
CREATE TABLE "textbook_loan_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"isee_cents" integer,
	"dependent_children" smallint,
	"notes" text,
	"submitted_by" text NOT NULL,
	"status" "textbook_loan_request_status" DEFAULT 'submitted' NOT NULL,
	"decision_note" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_loan_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_loan_requests_values_check" CHECK (("textbook_loan_requests"."isee_cents" is null or "textbook_loan_requests"."isee_cents" >= 0) and ("textbook_loan_requests"."dependent_children" is null or "textbook_loan_requests"."dependent_children" >= 0)),
	CONSTRAINT "textbook_loan_requests_decision_check" CHECK (("textbook_loan_requests"."status" = 'submitted' and "textbook_loan_requests"."decided_at" is null) or ("textbook_loan_requests"."status" <> 'submitted' and "textbook_loan_requests"."decided_at" is not null and "textbook_loan_requests"."decided_by" is not null))
);--> statement-breakpoint
CREATE TABLE "textbook_loans" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"copy_id" text NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"request_id" text,
	"delivered_on" date NOT NULL,
	"condition_out" "textbook_copy_condition" NOT NULL,
	"due_on" date NOT NULL,
	"delivered_by" text NOT NULL,
	"returned_on" date,
	"condition_in" "textbook_copy_condition",
	"return_notes" text,
	"returned_recorded_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_loans_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_loans_due_check" CHECK ("textbook_loans"."due_on" >= "textbook_loans"."delivered_on"),
	CONSTRAINT "textbook_loans_return_check" CHECK (("textbook_loans"."returned_on" is null and "textbook_loans"."condition_in" is null and "textbook_loans"."returned_recorded_by" is null) or ("textbook_loans"."returned_on" >= "textbook_loans"."delivered_on" and "textbook_loans"."condition_in" is not null and "textbook_loans"."returned_recorded_by" is not null))
);--> statement-breakpoint
CREATE TABLE "textbook_aids" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "textbook_aid_kind" NOT NULL,
	"amount_cents" integer NOT NULL,
	"source" text NOT NULL,
	"received_on" date NOT NULL,
	"reference" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_aids_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_aids_amount_check" CHECK ("textbook_aids"."amount_cents" > 0),
	CONSTRAINT "textbook_aids_source_check" CHECK (btrim("textbook_aids"."source") <> '')
);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_criteria" text[] DEFAULT '{isee,submitted_at}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_isee_max_cents" integer;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_return_by" text DEFAULT '06-30' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_loan_check" CHECK ("schools"."textbook_loan_return_by" ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and ("schools"."textbook_loan_isee_max_cents" is null or "schools"."textbook_loan_isee_max_cents" > 0));--> statement-breakpoint
-- FK alla scuola e agli utenti (school_id → schools.id; recorded_by, submitted_by, decided_by,
-- delivered_by, returned_recorded_by → users.id), come genera drizzle-kit.
ALTER TABLE "textbook_copies" ADD CONSTRAINT "textbook_copies_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_copies" ADD CONSTRAINT "textbook_copies_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_delivered_by_users_id_fk" FOREIGN KEY ("delivered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_returned_recorded_by_users_id_fk" FOREIGN KEY ("returned_recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- FK nella stessa scuola (sameSchool).
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_copy_fk" FOREIGN KEY ("school_id","copy_id") REFERENCES "public"."textbook_copies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."textbook_loan_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_copies_inventory_unique" ON "textbook_copies" USING btree ("school_id","inventory_number") WHERE "textbook_copies"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "textbook_copies_isbn_idx" ON "textbook_copies" USING btree ("school_id","isbn");--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_loan_requests_unique" ON "textbook_loan_requests" USING btree ("school_id","student_id","school_year_id") WHERE "textbook_loan_requests"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_loans_open_unique" ON "textbook_loans" USING btree ("school_id","copy_id") WHERE "textbook_loans"."returned_on" is null and "textbook_loans"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "textbook_loans_student_idx" ON "textbook_loans" USING btree ("school_id","student_id");--> statement-breakpoint
CREATE INDEX "textbook_aids_student_idx" ON "textbook_aids" USING btree ("school_id","student_id");
```

Le colonne di `schools` hanno un default: le scuole esistenti partono dal comportamento suggerito
(ISEE più basso, poi ordine di arrivo; nessuna soglia; restituzione entro il 30 giugno).

## 2. Migrazione 0193 — RLS, grant e guardie (scritta a mano, `0193_textbook_loans_rls.sql`)

```sql
-- RLS, grants and guards for books on loan (TXT-3, 0192): copies change only their state (at a
-- return) and leave the stock by cancellation; a request is decided once; a loan is returned once;
-- aids are only appended. Nothing is deleted. How the school lends is three columns of schools.
SELECT registro_enable_tenant_rls(t::regclass)
FROM unnest(ARRAY['textbook_copies', 'textbook_loan_requests', 'textbook_loans', 'textbook_aids']) AS t;--> statement-breakpoint
GRANT SELECT, INSERT ON textbook_copies, textbook_loan_requests, textbook_loans, textbook_aids TO registro_app;--> statement-breakpoint
GRANT UPDATE (condition, cancelled_at, cancelled_by, cancellation_reason) ON textbook_copies TO registro_app;--> statement-breakpoint
GRANT UPDATE (status, decision_note, decided_by, decided_at, cancelled_at, cancelled_by, cancellation_reason) ON textbook_loan_requests TO registro_app;--> statement-breakpoint
GRANT UPDATE (returned_on, condition_in, return_notes, returned_recorded_by, cancelled_at, cancelled_by, cancellation_reason) ON textbook_loans TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON textbook_aids TO registro_app;--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['textbook_copies', 'textbook_loan_requests', 'textbook_loans', 'textbook_aids'] LOOP
    EXECUTE format(
      'CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason ON %I '
      'FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation()', t);
  END LOOP;
END;
$$;--> statement-breakpoint

-- A request is decided once; a decided one is not withdrawn.
CREATE FUNCTION registro_guard_loan_request_decision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status <> 'submitted' THEN
    RAISE EXCEPTION 'loan request already decided' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_loan_request_decision BEFORE UPDATE ON textbook_loan_requests
FOR EACH ROW EXECUTE FUNCTION registro_guard_loan_request_decision();--> statement-breakpoint

-- A loan comes back once: the return is not rewritten, a returned loan is not cancelled.
CREATE FUNCTION registro_guard_loan_return() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.returned_on IS NOT NULL THEN
    RAISE EXCEPTION 'loan already returned' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_loan_return BEFORE UPDATE ON textbook_loans
FOR EACH ROW EXECUTE FUNCTION registro_guard_loan_return();--> statement-breakpoint

GRANT UPDATE (textbook_loan_criteria, textbook_loan_isee_max_cents, textbook_loan_return_by) ON schools TO registro_app;
```

Nota: il trigger `guard_loan_request_decision` scatta anche sul ritiro, che l'API consente solo
prima della decisione (stessa regola di `guard_adoption_decision` in 0068).

## 3. Test da far girare con il database di test

- `packages/db/src/textbook-loans.test.ts` (RLS tra scuole, unicità, check, grant di colonna,
  parametri della scuola). Il caso «a student of another school» accetta
  `textbook_loans_student_fk` oppure `textbook_loans_open_unique` (la copia è già in prestito in quel
  momento): se si vuole il solo FK, prima restituire la copia.
- `apps/api/src/textbooks/txt-3.e2e.test.ts` (criteri, graduatoria che cambia con i criteri,
  domanda della famiglia senza anno = ultimo anno, consegna e restituzione con stato, vista della
  famiglia, contributi).
- `packages/db/src/core-model.test.ts` controlla da sé la RLS delle quattro tabelle nuove.

## 4. Voce per `docs/decisions.md`

```markdown
## 2026-11-08 — Comodato d'uso dei libri: criteri della scuola, non del registro (TXT-3)

Il registro tiene le copie che la scuola presta (ISBN, inventario, stato), le domande delle
famiglie, le consegne e le restituzioni con lo stato della copia, i contributi e i buoni libri per
studente. La graduatoria non ha un ordine fisso: `rankLoanRequests` riceve i criteri deliberati
dalla scuola nel loro ordine (`schools.textbook_loan_criteria`, tra ISEE più basso, più figli a
carico, prima classe, ordine di arrivo) e la soglia ISEE facoltativa
(`schools.textbook_loan_isee_max_cents`); a parità su tutti i criteri della scuola il posto è
condiviso, perché nessun criterio della scuola li separa. Il giorno di restituzione è della scuola
(`schools.textbook_loan_return_by`, 30 giugno all'inizio). La presidenza li cambia da «Libri in
comodato». L'ISEE resta nella domanda: non va nel registro delle azioni e non lo leggono i docenti.
La copia cambia solo lo stato, scritto a ogni restituzione; il prestito conserva lo stato in uscita
e al rientro. Nulla si cancella: copie fuori inventario, domande ritirate, consegne e contributi
registrati per errore si annullano con motivo.
```

## 5. Riga per `docs/devlog.md`

```markdown
- 2026-11-08 — TXT-3: comodato d'uso dei libri. Copie (ISBN, inventario, stato), domande delle
  famiglie in graduatoria con i criteri della scuola (`GET/POST school/textbook-loan-settings`),
  consegne e restituzioni con lo stato della copia, contributi e buoni libri per studente;
  `/libri/comodato` per la segreteria, `/famiglia/[sid]/comodato` per famiglia e studente.
  Quattro tabelle (`textbook_copies`, `textbook_loan_requests`, `textbook_loans`, `textbook_aids`)
  e tre colonne di `schools`: migrazioni 0192-0193 da generare. Test di dominio verdi; test db ed
  e2e scritti, da far girare con il database di test.
```

## 6. Da verificare

- **Criteri della graduatoria**: la normativa (L. 448/1998 art. 27, contributi regionali e comunali)
  lascia i criteri ai bandi e alle delibere del consiglio d'istituto. Il registro propone ISEE e
  ordine di arrivo come punto di partenza; verificare con una scuola vera se servono altri criteri
  (per esempio fratelli nella stessa scuola, disabilità) da aggiungere a `TEXTBOOK_LOAN_CRITERIA`
  (solo aggiunte).
- **Domanda senza ISEE con una soglia**: oggi è fuori graduatoria (`isee_missing`). Alcune scuole
  potrebbero metterla in fondo invece: se serve, diventa un'altra scelta della scuola.
- **Stati della copia** (`new`, `good`, `worn`, `damaged`, `lost`) sono un vocabolario fisso; una
  copia `damaged` o `lost` non si presta. Se una scuola vuole prestare anche copie danneggiate, è
  una scelta da rendere parametro.
- **Risarcimento** di una copia persa o danneggiata: non c'è; si potrebbe collegare ai pagamenti
  pagoPA (`apps/api/src/payments/`). Scheda nuova da aprire in `docs/gaps.md`.
- **Anno della domanda della famiglia**: senza `schoolYearId` l'API usa l'ultimo anno della scuola
  (le famiglie non leggono `GET school-years`). Se la scuola apre le domande per l'anno successivo
  prima di crearlo, la domanda va all'anno in corso.
- **Livello per «prima classe»**: è l'anno di corso della classe in cui lo studente è iscritto
  nell'anno della domanda; senza iscrizione in quell'anno il criterio non lo favorisce.

## 7. Lasciato aperto

- Nessun test e2e della webapp (Playwright) per le due schermate nuove: da aggiungere in
  `apps/web/e2e/admin.e2e.ts` e `family.e2e.ts` quando il database di sviluppo è acceso.
- `pnpm build` non lanciato (typecheck, lint, test, livelli e percorsi verdi).
- Nessuna notifica alla famiglia quando la domanda è decisa o il libro è in ritardo (si può
  aggiungere un tipo di notifica, solo in aggiunta).
