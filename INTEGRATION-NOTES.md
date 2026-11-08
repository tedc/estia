# TT-2 — Monte ore personale dello studente: note per l'integrazione

Ramo card/tt-2. Nessuna migrazione generata (vincolo del compito): lo schema Drizzle è
cambiato in `packages/db/src/schema/student-annual-minutes.ts` (tabella nuova) e
`packages/db/src/schema/schools.ts` (due colonne). Genera con `pnpm --filter @registro/db
db:generate` (dopo l'ultima, oggi `0181_meeting_days_rls.sql`), rivedi che il SQL coincida con
quello qui sotto, poi aggiungi a mano la migrazione RLS.

## SQL atteso (generato da drizzle-kit), es. `0182_student_annual_minutes.sql`

```sql
CREATE TABLE "student_annual_minutes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"annual_minutes" integer NOT NULL,
	"reason" text NOT NULL,
	"reference" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_annual_minutes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_annual_minutes_minutes_check" CHECK ("student_annual_minutes"."annual_minutes" > 0),
	CONSTRAINT "student_annual_minutes_reason_check" CHECK (length("student_annual_minutes"."reason") between 1 and 40),
	CONSTRAINT "student_annual_minutes_reference_check" CHECK ("student_annual_minutes"."reference" is null or length("student_annual_minutes"."reference") <= 300)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "personal_minutes_reasons" text[] DEFAULT '{reduced_timetable,religion_opt_out,exemption,other}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "personal_minutes_reference_required" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_annual_minutes" ADD CONSTRAINT "student_annual_minutes_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "student_annual_minutes_student_idx" ON "student_annual_minutes" USING btree ("student_id","school_year_id");
```

## SQL a mano, es. `0183_student_annual_minutes_rls.sql`

```sql
-- RLS, grants and guards for a student's own monte ore (0182, TT-2): an act, inserted and only
-- cancelled (a change is a new row). The school's choice of the reasons it admits and whether the
-- act is required are columns of schools.
SELECT registro_enable_tenant_rls('student_annual_minutes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_annual_minutes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_annual_minutes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_annual_minutes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (personal_minutes_reasons, personal_minutes_reference_required) ON schools TO registro_app;
```

Test da far girare con il database di sviluppo: `packages/db/src/student-annual-minutes.test.ts`
(RLS, niente UPDATE del contenuto né DELETE, annullamento una volta sola, FK con la scuola),
`apps/api/src/students/tt-2.e2e.test.ts` (non più saltato), più `core-model.test.ts` (RLS su ogni
tabella) e `student-lessons.e2e.test.ts`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Monte ore personale dello studente (TT-2)

Il monte ore personale è una riga di `student_annual_minutes` per studente e anno (minuti
dell'anno, motivo, atto che lo ha deciso, chi l'ha registrato), non colonne sull'iscrizione né ore
settimanali con date: l'atto (PEI, PDP, delibera del consiglio di classe) fissa di solito un monte
ore dell'anno, e la classe può cambiare durante l'anno senza che l'atto cambi. Vale l'ultima riga
non annullata dell'anno; un cambio è una riga nuova, un errore si annulla con il motivo. Lo
registra solo l'amministrazione (`register.admin`), mai oltre il monte ore della classe
(`above_class_minutes`); se il monte ore della classe poi scende sotto, il limite si calcola su
quello della classe (`effectiveAnnualMinutes`). Quali motivi la scuola ammette (orario ridotto,
religione non svolta con uscita da scuola, esonero, altro atto) e se l'atto è obbligatorio sono
scelte della scuola (`schools.personal_minutes_*`, «Parametri della scuola», all'inizio tutti i
motivi e atto obbligatorio): quali riducano il monte ore per legge resta da verificare. Gli
esoneri che esistono (`exemptions`, pratica di educazione fisica) non lo riducono: lo studente è
presente.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — TT-2: monte ore personale dello studente (`student_annual_minutes`, `POST/GET students/:id/annual-minutes`, annullamento), limite delle assenze calcolato su di esso (`validity.annualMinutesSource`), motivi ammessi e atto obbligatorio scelti dalla scuola (`GET`/`POST school/personal-minutes-settings`); blocchi in «Parametri della scuola» e nella scheda dello studente della segreteria. 5 test di dominio nuovi, e2e TT-2 attivo (6 casi), test RLS nuovo; migrazione da generare. Aperto: quali motivi riducono il monte ore per legge.
```

## Da `docs/gaps.md`

Togli TT-2 dall'indice (fatto il 8/11).

## Da verificare

- **Quali motivi riducono per legge il monte ore** (DPR 122/2009 art. 14 c. 7 parla di «orario
  annuale personalizzato»): orario ridotto deciso nel PEI o nel PDP; ore di religione degli studenti
  che non se ne avvalgono ed escono da scuola (C.M. 20/2011 e successive: da confermare); esoneri
  diversi dalla pratica di educazione fisica. Per ora sono quattro motivi che la scuola ammette o no
  (`personal_minutes_reasons`); nessuno è applicato da solo.
- **Monte ore personale senza classe nell'anno**: l'API lo accetta senza confronto (non c'è un
  monte ore della classe); il limite applica comunque il minore tra i due quando la classe c'è.
- **Il monte ore personale non riduce le ore calcolate dal registro** (lezioni effettive):
  si confronta con le assenze registrate come per la classe. Se lo studente esce ogni giorno a
  un'ora fissa per l'orario ridotto, quelle uscite non vanno registrate come assenze (vale già il
  permesso permanente con `countsAsDerogation`, da chiarire con una scuola).
- Il motivo e l'atto possono rivelare dati di salute (PEI): la lista è solo per l'amministrazione;
  il docente vede solo il limite già calcolato. Valutare se leggere la lista vada in `audit_log`.
- Web: nessun test e2e Playwright aggiunto per i due blocchi (da aggiungere in `apps/web/e2e/admin.e2e.ts`
  con `expectAccessible`).
