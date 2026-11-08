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

---

# INTEGRATION-NOTES — HYB-11 (registro di classe su carta, esito dell'evacuazione)

Ramo card/hyb-11, sopra card/hyb-1 (unito con `git merge card/hyb-1`). Scheda: `docs/tasks/HYB-11.md`.

## SQL (serve una migrazione: due file, schema e RLS)

Generare lo schema con `pnpm --filter @registro/db db:generate --name hyb_11_paper_register` e
confrontarlo con questo (i nomi delle chiavi esterne verso `users` e `schools` sono quelli di
Drizzle). Poi il file RLS a mano, come `0193_substitution_signatures_rls.sql`.

```sql
-- NNNN_hyb_11_paper_register.sql
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'class_day_sheet';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'evacuation_roll_call';--> statement-breakpoint
CREATE TABLE "lesson_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"teacher_id" text NOT NULL,
	"subject_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "lesson_paper_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "lesson_paper_signatures_slot_check" CHECK ("lesson_paper_signatures"."slot" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "class_day_sheets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"created_by" text NOT NULL,
	CONSTRAINT "class_day_sheets_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "evacuation_roll_calls" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"list_time" text,
	"called_at" text NOT NULL,
	"source" text NOT NULL,
	"class_event_id" text,
	"expected_count" smallint NOT NULL,
	"present_student_ids" text[] NOT NULL,
	"missing_student_ids" text[] NOT NULL,
	"extra_student_ids" text[] NOT NULL,
	"note" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "evacuation_roll_calls_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "evacuation_roll_calls_slot_check" CHECK ("evacuation_roll_calls"."slot" between 1 and 12),
	CONSTRAINT "evacuation_roll_calls_source_check" CHECK ("evacuation_roll_calls"."source" in ('register', 'paper'))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "lesson_signature_channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "evacuation_roll_call_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_paper_signatures" ADD CONSTRAINT "lesson_paper_signatures_subject_fk" FOREIGN KEY ("school_id","subject_id") REFERENCES "public"."subjects"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "class_day_sheets" ADD CONSTRAINT "class_day_sheets_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evacuation_roll_calls" ADD CONSTRAINT "evacuation_roll_calls_class_event_fk" FOREIGN KEY ("school_id","class_event_id") REFERENCES "public"."class_events"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_paper_signatures_class_date_idx" ON "lesson_paper_signatures" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "lesson_paper_signatures_standing_unique" ON "lesson_paper_signatures" USING btree ("school_id","class_group_id","date","slot","teacher_id") WHERE "lesson_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "class_day_sheets_day_unique" ON "class_day_sheets" USING btree ("school_id","class_group_id","date");--> statement-breakpoint
CREATE INDEX "evacuation_roll_calls_class_date_idx" ON "evacuation_roll_calls" USING btree ("class_group_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "evacuation_roll_calls_standing_unique" ON "evacuation_roll_calls" USING btree ("school_id","class_group_id","date","slot") WHERE "evacuation_roll_calls"."cancelled_at" is null;
```

```sql
-- NNNN+1_hyb_11_paper_register_rls.sql
-- RLS, grants and guards of the class register on paper (HYB-11): a paper signature and a roll
-- call are written once and only cancelled, with a reason; the day's sheet is written once and
-- never changed (its scan is an attachment). The school's choice is two columns of schools.
SELECT registro_enable_tenant_rls('lesson_paper_signatures'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON lesson_paper_signatures TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON lesson_paper_signatures TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON lesson_paper_signatures FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
SELECT registro_enable_tenant_rls('class_day_sheets'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON class_day_sheets TO registro_app;--> statement-breakpoint
SELECT registro_enable_tenant_rls('evacuation_roll_calls'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON evacuation_roll_calls TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON evacuation_roll_calls TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON evacuation_roll_calls FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (lesson_signature_channel, evacuation_roll_call_channel) ON schools TO registro_app;
```

## Cosa è entrato

- Dominio `packages/domain/src/paper-register.ts`: `PaperRegisterPolicy` e
  `DEFAULT_PAPER_REGISTER_POLICY` (`register`, `both`), `hourProgress`/`hourCountsSigned`
  (sopra `actProgress`), `checkLessonPaperSignature` (sopra `checkPaperRecord`, in più
  `future_day`), `ROLL_CALL_SOURCES`, `rollCallSourceAllowed`, `rollCallOf` (presenti, mancanti,
  non attesi; `not_enrolled`, `nobody_expected`), `drillSummary`. Test: 9.
- Id `lps_`, `cds_`, `evr_`; allegati `class_day_sheet`, `evacuation_roll_call` (dominio e contratti).
- Contratti `packages/contracts/src/paper-register.ts`; `ROLL_CALL_SOURCES` controllato in
  `apps/api/src/common/vocabulary.test.ts`.
- Schema `packages/db/src/schema/paper-register.ts` (tre tabelle) e due colonne di `schools`;
  test con database `packages/db/src/paper-register.test.ts`.
- API: modulo `apps/api/src/paper-register/` (foglio del giorno, «firmata sul foglio», foglio da
  allegare; `paper-hours.ts` per i cruscotti), `apps/api/src/safety/roll-calls.*` (appello,
  riepilogo); `PAPER_REGISTER` in `criteria.ts` con la rotta `GET`/`POST /school/paper-register-settings`;
  `owner-access.ts` per i due allegati. Cruscotti: `GET /office/today` e `GET /statistics/unsigned-hours`
  contano le ore firmate sul foglio dove la scuola usa la carta; `today` non conta come da firmare
  le ore segnate sul foglio, e con la sola carta non chiede le ore dell'orario (le supplenze
  seguono la scelta di SUB-7). `safety.service.ts`: esportati `hourOf` e `classEvacuation`.
  E2e `apps/api/src/register/hyb-11.e2e.test.ts` (da far girare con il database).
- Web: blocco «Registro su carta» in `/segreteria/parametri`; «Foglio del giorno» nella scheda
  «Ore» della classe (stampa A4 di ore e appello con `PrintPage`, «Firmata sul foglio» e «Togli il
  segno» per la segreteria, scansione); `classi/[id]/evacuazione`: le spunte si salvano come
  appello (ora dell'appello, da dove), appelli del giorno con i mancanti, annullamento, scansione
  del foglio spuntato, stampa con `PrintPage`; «Prove di evacuazione» in `/statistiche`
  (presidenza). Componente nuovo `apps/web/src/components/paper-scan.tsx` (scansione di un foglio
  firmato). Test web: `day-sheet-state.test.ts`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Registro di classe su carta: l'ora, non la lezione; l'appello come atto (HYB-11)

La firma su carta di un'ora si registra sull'ora (classe, giorno, ora, docente, materia) e non
sulla lezione del registro, perché nei giorni senza rete la lezione nel registro spesso non c'è:
la tabella `lesson_paper_signatures` non tocca `lesson_signatures`, così l'ora conta come firmata
nei cruscotti dove la scuola usa la carta senza diventare la firma del docente, che può ancora
firmare nel registro e vince (HYB-1). La scuola sceglie dove si firmano le ore (all'inizio solo
nel registro, come prima) e chi salva l'appello al punto di raccolta (all'inizio il docente o la
segreteria): `schools.lesson_signature_channel`, `schools.evacuation_roll_call_channel`, blocco
«Registro su carta» nei parametri. L'appello di evacuazione è un atto (`evacuation_roll_calls`):
l'API ricalcola chi era atteso a quell'ora, il docente o la segreteria spuntano i presenti, i
mancanti sono il resto; si collega alla prova `evacuation_drill` della classe se annotata, si
annulla con motivo. Gli id degli studenti sono in array (controllati dall'API sull'iscrizione del
giorno), non in una tabella figlia: l'appello non si modifica, si annulla e si rifà.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — HYB-11: registro di classe su carta: scelta della scuola (firma delle ore, appello
  di evacuazione) in `/segreteria/parametri`; foglio del giorno stampabile nella scheda «Ore» della
  classe; «firmata sul foglio» registrata dalla segreteria, annullabile, conta nei cruscotti senza
  diventare la firma del docente; scansione del foglio; appello al punto di raccolta salvato dal
  docente o dal foglio spuntato, collegato alla prova di evacuazione, riepilogo dell'anno in
  `/statistiche`. Tre tabelle, due colonne di `schools`, due tipi di allegato: migrazione da
  generare. Test: dominio +9, web +2, db +5 ed e2e +9 (con database). Aperto: e2e Playwright.
```

## Aperto, da verificare

- **Migrazione**: non generata (vincolo del ramo). Generare, confrontare con l'SQL sopra, aggiungere
  il file RLS, poi far girare `packages/db/src/paper-register.test.ts`,
  `apps/api/src/register/hyb-11.e2e.test.ts` e gli e2e già esistenti di `office`, `statistics`,
  `today`, `safety` (toccati per contare le ore firmate sul foglio: con la scelta iniziale
  `register` non cambia nulla).
- **Da verificare** (norma): il valore della firma su carta riportata dalla segreteria. Il
  registro la tratta come trascrizione di un atto cartaceo (autore e data della registrazione,
  scansione facoltativa), non come firma del docente; se la scuola vuole il foglio come originale
  conservato, la scansione dovrebbe diventare obbligatoria o protocollata: oggi è facoltativa, come
  chiede la scheda.
- **Da verificare** (norma): il numero di prove di evacuazione dell'anno (il D.M. 26/8/1992 ne
  indica almeno due). Il riepilogo conta le prove e segnala le classi senza; una soglia per
  scuola («prove attese nell'anno») non c'è: se serve, un gruppo in `criteria.ts`.
- L'argomento scritto sul foglio non si trascrive nel registro dalla segreteria: resta sul foglio
  (scansione); il docente può scrivere la lezione nel registro dopo. Se si vuole la trascrizione,
  un campo `topic` facoltativo in `lesson_paper_signatures`.
- «Firmata sul foglio» si registra per chi ha un ruolo di personale nella scuola; non si controlla
  che il docente abbia l'ora nell'orario (supplenze, anticipi su carta).
- Con la sola carta `/oggi` non mostra più le ore dell'orario da firmare: coerente con
  `actProgress` (`askInRegister` falso), da confermare con l'umano.
- Gli e2e Playwright della webapp (`apps/web/e2e/`) non coprono le nuove schermate; la scheda «Ore»
  della classe va controllata a mano per la segreteria (se le schede della classe le sono visibili).
- Le schede che si sovrappongono (PLAN-5, DEL-2, REG-8, PERS-12, PROT-5) non sono state toccate;
  il registro di emergenza del protocollo resta PROT-5.
