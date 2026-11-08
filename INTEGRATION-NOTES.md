# INTEGRATION-NOTES — HYB-8 (provvedimenti e note tra carta e registro)

Ramo card/hyb-8, costruito sopra card/hyb-1 (unito all'inizio: le note di HYB-1 restano sotto,
in fondo a questo file). Scheda: `docs/tasks/HYB-8.md`.

## SQL (serve una migrazione: schema + RLS, due file come 0192/0193)

Solo lo schema Drizzle è cambiato (`packages/db/src/schema/discipline.ts`, `schools.ts`), più due
valori nuovi dell'enum `attachment_owner_kind` (da `ATTACHMENT_OWNER_KINDS` del dominio). Generare
con `pnpm --filter @registro/db db:generate --name discipline_paper` al primo numero libero e
confrontare con questo SQL atteso; poi a mano il file `_rls`.

### Schema (atteso da `db:generate`)

```sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'disciplinary_measure_delivery';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'disciplinary_appeal';--> statement-breakpoint
CREATE TABLE "disciplinary_measure_views" (
	"school_id" text NOT NULL,
	"measure_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disciplinary_measure_views_measure_id_user_id_pk" PRIMARY KEY("measure_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "disciplinary_measure_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"measure_id" text NOT NULL,
	"delivered_on" date NOT NULL,
	"signer_name" text NOT NULL,
	"guardian_user_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "disciplinary_measure_deliveries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "disciplinary_measure_deliveries_signer_check" CHECK (btrim("disciplinary_measure_deliveries"."signer_name") <> '')
);
--> statement-breakpoint
CREATE TABLE "note_views" (
	"school_id" text NOT NULL,
	"note_id" text NOT NULL,
	"student_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "note_views_note_id_student_id_user_id_pk" PRIMARY KEY("note_id","student_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "note_paper_acknowledgements" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note_id" text NOT NULL,
	"student_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "note_paper_acknowledgements_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD COLUMN "via" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD COLUMN "signer_name" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "discipline_measure_notice" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "discipline_appeal" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "note_acknowledgement" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "note_acknowledgement_scope" text DEFAULT 'disciplinary' NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_note_fk" FOREIGN KEY ("school_id","note_id") REFERENCES "public"."notes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_note_fk" FOREIGN KEY ("school_id","note_id") REFERENCES "public"."notes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "disciplinary_measure_deliveries_standing_unique" ON "disciplinary_measure_deliveries" USING btree ("school_id","measure_id") WHERE "disciplinary_measure_deliveries"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "note_paper_acknowledgements_standing_unique" ON "note_paper_acknowledgements" USING btree ("school_id","note_id","student_id") WHERE "note_paper_acknowledgements"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_via_check" CHECK (("disciplinary_appeals"."via" = 'register' and "disciplinary_appeals"."signer_name" is null) or ("disciplinary_appeals"."via" in ('paper', 'pec') and "disciplinary_appeals"."signer_name" is not null and btrim("disciplinary_appeals"."signer_name") <> ''));
```

I ricorsi esistenti prendono `via = 'register'` e `signer_name` nullo: il controllo
`disciplinary_appeals_via_check` passa su tutte le righe.

### RLS, grant e guardie (file `_rls`, modello 0193 e 0142)

```sql
-- RLS, grants and guards for discipline between paper and register (HYB-8): notices taken in the
-- register are written once and never changed; receipts and «visti» on paper are cancelled with a
-- reason, never deleted. The school's choice is four columns of schools.
SELECT registro_enable_tenant_rls('disciplinary_measure_views'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON disciplinary_measure_views TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('note_views'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_views TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('disciplinary_measure_deliveries'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON disciplinary_measure_deliveries TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON disciplinary_measure_deliveries TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON disciplinary_measure_deliveries FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('note_paper_acknowledgements'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON note_paper_acknowledgements TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON note_paper_acknowledgements TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON note_paper_acknowledgements FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (discipline_measure_notice, discipline_appeal, note_acknowledgement, note_acknowledgement_scope) ON schools TO registro_app;
```

`disciplinary_appeals` ha già `GRANT SELECT, INSERT` sulla tabella intera (0103): le due colonne
nuove si scrivono all'inserimento senza altri grant, e non devono essere aggiornabili (nessun
`GRANT UPDATE` su `via`, `signer_name`). L'indice `disciplinary_appeals_standing_unique` (0103)
resta: l'API rifiuta prima con `appeal_standing` (422).

Dopo la migrazione girano `packages/db/src/discipline-paper.test.ts` (RLS, grant, indici, chiavi
tra scuole), `apps/api/src/discipline/hyb-8.e2e.test.ts` e la riga nuova di
`apps/api/src/school-settings/criteria.e2e.test.ts`; `core-model.test.ts` controlla che le quattro
tabelle nuove abbiano la RLS.

## Voce per docs/decisions.md

```markdown
## 2026-11-08 — Provvedimenti e note tra carta e registro (HYB-8)

Sopra i mattoni di HYB-1, la scuola sceglie in «Parametri» (presidenza) per tre passi — la
comunicazione del provvedimento alla famiglia, il ricorso all'organo di garanzia, il «visto»
delle note — se si fanno nel registro, su carta o in tutti e due i modi (all'inizio tutti e due:
vale l'uno o l'altro), e quali note chiedono il «visto» (nessuna, le disciplinari, tutte quelle
che la famiglia vede; all'inizio le disciplinari, quelle che di solito si fanno firmare sul
diario). Nel registro la presa visione è una riga per persona con data e ora, che non si cambia
(`disciplinary_measure_views`, `note_views`, come `communication_recipients.read_at`); la
prende un genitore che può agire sul libretto o lo studente maggiorenne. Su carta la segreteria
(chi ha `students.special`) stampa la lettera con la ricevuta e registra «consegnato e firmato»
con il giorno e chi ha firmato (un genitore dell'elenco o un nome scritto), annullabile con
motivo e con la scansione facoltativa; registra i ricorsi arrivati su carta o via PEC con il
giorno di presentazione, che è quello che conta per il termine di `checkAppeal`, non il giorno in
cui si registra. Il «visto firmato sul diario» lo segna un docente della classe. Una presa visione
nel registro vince sulla carta e resta mostrata anche se poi la scuola sceglie solo la carta. La
notifica del provvedimento alla famiglia resta com'era, qualunque sia la scelta. Il termine del
ricorso continua a contare dalla decisione (REG-8 deciderà se dalla comunicazione).
```

## Riga per docs/devlog.md

```markdown
- 2026-11-08 — HYB-8: provvedimenti e note tra carta e registro. La scuola sceglie
  (`GET/POST school/discipline-paper-settings`, blocco «Provvedimenti e note: registro e carta» in
  Parametri) per presa visione, ricorso e «visto» delle note: registro, carta o tutti e due.
  Presa visione e «visto» nel registro con data e ora (famiglia, scheda «oggi»); lettera
  stampabile con ricevuta, «consegnato e firmato», ricorso su carta o PEC con il giorno di
  presentazione (conta per il termine), «visto sul diario» del docente, tutti annullabili con
  motivo; scansioni come allegati. 4 tabelle nuove, 2 colonne ai ricorsi, 4 a `schools`
  (migrazione da generare: SQL in INTEGRATION-NOTES). Test: 15 di dominio, 3 della webapp,
  RLS e e2e scritti (saltati senza database).
```

## Per docs/gaps.md

Chiudere la scheda HYB-8 (fatta). Restano aperte, da valutare come schede nuove:

- la famiglia non ha ancora una schermata per **presentare il ricorso** nel registro (l'API
  `POST disciplinary-measures/:id/appeals` c'era già, senza interfaccia); né c'è una schermata per
  elencare e **decidere i ricorsi** (`disciplinary-appeals/:id/decision`): oggi nella scheda dello
  studente si vede solo l'ultimo ricorso, la via e se è deciso;
- un **promemoria** alla famiglia (o un elenco per la segreteria) dei provvedimenti senza presa
  visione né ricevuta dopo N giorni (N parametro della scuola).

## Da verificare

- **Termine del ricorso** (DPR 249/1998, art. 5, c. 1: «entro quindici giorni dalla
  comunicazione»): oggi conta dalla decisione (`checkAppeal`, scelta prudente già annotata nel
  dominio). Ora che il registro conosce il giorno della comunicazione (prima presa visione o
  ricevuta firmata), REG-8 (Statuto vigente) può decidere se contare da lì, come parametro della
  scuola; i 15 giorni non sono ancora un parametro della scuola (`DEFAULT_APPEAL_DAYS`).
- **Valore iniziale del «visto»**: le note disciplinari (`noteAcknowledgementScope =
  'disciplinary'`). La scheda dice «iniziale: entrambi» per i canali; per quali note chiederlo
  ho scelto le disciplinari: con «tutte» ogni nota didattica chiederebbe una firma.
- **Studente minorenne**: la presa visione nel registro la danno solo un genitore (che può agire
  sul libretto: non escluso dal giudice né, per il maggiorenne, dalla sua scelta) o lo studente
  maggiorenne; lo studente minorenne vede il provvedimento ma non conferma per la famiglia.
- **Lettera**: il testo stampato dice «nei termini del regolamento di istituto» senza i giorni,
  finché il termine non è un parametro della scuola.

---

# INTEGRATION-NOTES — HYB-1 (mattoni comuni dei flussi ibridi)

Ramo card/hyb-1. Scheda: `docs/tasks/HYB-1.md`.

## SQL

**Nessuna migrazione.** La scheda lo chiede («le tabelle restano per flusso»). La tabella di SUB-7
`substitution_paper_signatures` ora è scritta con `paperRecordColumns()` e `standingRecordIndex()`
(`packages/db/src/schema/columns.ts`), ma descrive le stesse colonne, la stessa chiave esterna
`substitution_paper_signatures_recorded_by_users_id_fk` e lo stesso indice parziale di 0192:
lo controlla `packages/db/src/paper-records.test.ts` (gira senza database). All'integrazione,
per scrupolo: `pnpm --filter @registro/db db:generate --name hyb_1_check` deve dire che non c'è
nulla da generare (se generasse qualcosa, non va unito: va corretto l'helper).

Il modello SQL per le tabelle di carta delle schede HYB-2…HYB-11 (ognuna la sua), da copiare:

```sql
CREATE TABLE "<flusso>_paper_records" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL REFERENCES "schools"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"<atto>_id" text NOT NULL,
	"recorded_by" text NOT NULL REFERENCES "users"("id"),
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "<flusso>_paper_records_school_id_id_unique" UNIQUE("school_id","id")
);
-- + sameSchool sull'atto, + indice unico parziale (school_id, <atto>_id) WHERE cancelled_at IS NULL
SELECT registro_enable_tenant_rls('<flusso>_paper_records'::regclass);
GRANT SELECT, INSERT ON <flusso>_paper_records TO registro_app;
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON <flusso>_paper_records TO registro_app;
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON <flusso>_paper_records FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();
-- la scelta della scuola: ALTER TABLE schools ADD COLUMN "<flusso>_<passo>" text DEFAULT 'both' NOT NULL;
-- GRANT UPDATE ("<flusso>_<passo>") ON schools TO registro_app;
```

## Cosa è entrato

- Dominio `packages/domain/src/paper-or-register.ts`: `ACT_CHANNELS`/`ActChannel`, `inRegister`,
  `onPaper`, `paperInUse`, `actChannelOf(stored, fallback)`, `actProgress(trace, channel)`
  (`where`, `at`, `askInRegister`, `signOnPaper`), `checkPaperRecord(channels, { marked, refusal })`.
  `substitution-signatures.ts` (SUB-7) è riscritto sopra: `SIGNATURE_CHANNELS = ACT_CHANNELS`,
  `substitutionProgress` = due `actProgress`, `checkPaperSignature` = `checkPaperRecord` con
  `substitution_cancelled`; i suoi test non sono cambiati e sono verdi.
- Contratti `packages/contracts/src/paper-or-register.ts`: `ACT_CHANNELS`, `ActChannelSchema`,
  `PaperRecordSchema` (= `PaperSignatureSchema` di SUB-7), `ActProgressSchema`; controllo di
  allineamento con il dominio in `apps/api/src/common/vocabulary.test.ts`.
- API `apps/api/src/common/paper-records.ts`: `standingPaperRecords` (un'unica query per un
  elenco), `standingPaperRecord`, `requirePaperRecord` (codici stabili, messaggi del flusso),
  `cancelStandingPaperRecord` (annulla con motivo, 404 con il codice del flusso). SUB-7 li usa
  (`PAPER_SIGNATURES` in `apps/api/src/substitutions/signature-traces.ts`): stesse risposte,
  stessi codici, stesse righe di `audit_log`; lo coprono gli e2e già esistenti
  `apps/api/src/substitutions/sub-7.e2e.test.ts` (da far girare con il database).
- Web `apps/web/src/components/print-sheet.tsx`: `PrintSheet`, `PrintPage`, `printSheet()`,
  `signedInRegisterText`, `printedText`; CSS in `globals.css` (`@page sheet` A4 15 mm, solo per i
  fogli; intestazione e piè di pagina). Test del componente `print-sheet.test.tsx` (render in
  markup, senza browser: la configurazione di vitest della web ora prende anche `*.test.tsx` e
  l'alias `@`). Il foglio firme di `/segreteria/supplenze` lo usa.
- `AGENTS.md` §7: la regola dei flussi ibridi. Ricetta «Rendere ibrido un flusso» in
  `docs/contributing.md`; `docs/data-model.md`, `docs/api.md`, `apps/web/AGENTS.md`.

## Unica differenza visibile per SUB-7

Il foglio firme stampato ora ha in alto il nome della scuola e in fondo «Stampato il … alle …»
(il componente comune). Righe, colonne, testo «firmata nel registro» e colonna «Firma» (assente
con il solo registro) sono gli stessi. Gli e2e Playwright di `apps/web/e2e/admin.e2e.ts` non
guardano il foglio stampato; da riprovare a mano una stampa (anteprima di Chrome).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Flussi ibridi: mattoni comuni, tabelle per flusso (HYB-1)

Ogni flusso della scuola è ibrido, carta e registro: la scuola sceglie per ogni passo `register`,
`paper` o `both` (`ActChannel`), e l'atto su carta si registra con autore e data, si annulla con
motivo. Invece di una tabella unica di «firme su carta» per tutti i flussi, ogni flusso ha la sua
tabella fatta allo stesso modo (`paperRecordColumns()`, `standingRecordIndex()`), perché ognuna
ha la sua chiave esterna nella stessa scuola, la sua RLS e i suoi dati in più (data del foglio,
genitore che ha firmato) e alcune contengono dati particolari (PEI, PDP). In comune sono il
dominio (`actProgress`, `checkPaperRecord`), i contratti (`PaperRecordSchema`,
`ActProgressSchema`), l'aiuto dell'API (`apps/api/src/common/paper-records.ts`) e il foglio
stampabile (`PrintSheet`). L'atto fatto nel registro vince sempre su quello di carta e resta
visibile anche se la scuola poi sceglie la sola carta. Le supplenze (SUB-7) sono passate sopra
questi mattoni senza cambiare comportamento.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-1: mattoni comuni dei flussi ibridi carta/registro: `paper-or-register.ts`
  (dominio e contratti), `paperRecordColumns()`/`standingRecordIndex()`, `apps/api/src/common/paper-records.ts`
  nell'API, `PrintSheet` A4 nella web; SUB-7 migrato sopra senza cambiare comportamento (test
  invariati, SQL di 0192 identico); regola in AGENTS.md §7. Nessuna migrazione. Test: dominio
  +7, db +1 (senza database), web +3. Aperto: HYB-2…HYB-11.
```

## Aperto, da verificare

- **Da verificare**: le schede HYB parlano di «data del foglio» e di «chi ha firmato» (genitore,
  studente maggiorenne): non sono nei mattoni comuni perché la tabella di SUB-7 non li ha e la
  scheda vieta migrazioni. Ogni scheda li aggiunge come colonne sue (`signed_on date`,
  `signed_by_guardian_id`); se l'umano li vuole comuni, un `paperSheetColumns()` in `columns.ts`.
- La scansione facoltativa resta un `ATTACHMENT_OWNER_KINDS` per flusso (come
  `substitution_sheet`): nessun aiuto comune, è già un valore aggiunto all'enum per ognuno.
- `/segreteria/parametri` non ha un blocco HYB-1: la scheda non introduce scelte nuove (la scelta
  di SUB-7 resta il blocco «Firme delle supplenze»). Le scelte delle altre schede usano
  `ActChannelSchema` e un blocco ciascuna.
- `docs/gaps.md`: la riga di HYB-1 (e delle HYB-2…HYB-11, se non ci sono ancora) va aggiunta o
  segnata fatta dall'integratore; le schede HYB-2…HYB-11 non sono in questo ramo.
- L'elenco di evacuazione (`classi/[id]/evacuazione`) non è passato su `PrintPage`: lo farà HYB-11,
  che ne cambia anche il contenuto (esito salvato).
