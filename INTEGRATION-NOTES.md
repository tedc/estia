# PLAN-8: note per l'integratore

Branch card/plan-8. Lo schema Drizzle è aggiornato (`packages/db/src/schema/student-plans.ts`,
`register.ts`, `schools.ts`); le migrazioni le genera e rivede l'integratore. Nessun database
è stato toccato.

## SQL necessario

Due migrazioni, nell'ordine (numeri dopo l'ultima unita). `ALTER TYPE … ADD VALUE` non si usa
nella stessa transazione in cui il valore nuovo viene già adoperato: la prima migrazione aggiunge
solo il valore.

### 1. `NNNN_pfp_kind.sql`

```sql
ALTER TYPE "public"."student_plan_kind" ADD VALUE 'pfp';
```

### 2. `NNNN+1_student_athletes.sql`

```sql
CREATE TABLE "student_athletes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"discipline" text NOT NULL,
	"level" text NOT NULL,
	"federation" text,
	"school_tutor_id" text NOT NULL,
	"sport_tutor_name" text NOT NULL,
	"sport_club" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "student_athletes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "student_athletes_text_check" CHECK (length("student_athletes"."discipline") between 1 and 120 and length("student_athletes"."level") between 1 and 200 and length("student_athletes"."sport_tutor_name") between 1 and 120 and length("student_athletes"."sport_club") between 1 and 160 and ("student_athletes"."federation" is null or length("student_athletes"."federation") <= 160))
);--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_tutor_id_users_id_fk" FOREIGN KEY ("school_tutor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_athletes" ADD CONSTRAINT "student_athletes_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "student_athletes_current_unique" ON "student_athletes" USING btree ("student_id","school_year_id") WHERE "student_athletes"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "motive" text;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_motive_check" CHECK ("justifications"."motive" is null or "justifications"."motive" in ('sport_competition', 'sport_training'));--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sport_levels" text[];--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "sport_motive_requires_athlete" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "derogation_motives" text[] DEFAULT '{sport_competition}' NOT NULL;
```

(Lasciare che `drizzle-kit generate` produca il file e confrontarlo con questo: nomi dei vincoli
e ordine devono coincidere; il `sameSchool()` di `columns.ts` decide il nome delle FK composte.)

### 3. `NNNN+2_student_athletes_rls.sql`

```sql
-- RLS and grants for the student-athletes of high level (PLAN-8): a recognition is an act, added
-- and annulled once with a reason, never changed or deleted. The sporting motive of a
-- justification is written with it (INSERT is already granted on justifications).
SELECT registro_enable_tenant_rls('student_athletes'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON student_athletes TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON student_athletes TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON student_athletes FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (sport_levels, sport_motive_requires_athlete, derogation_motives) ON schools TO registro_app;
```

Poi, con il database di test: `packages/db/src/student-athletes.test.ts`,
`apps/api/src/student-athletes/student-athletes.e2e.test.ts` e
`pnpm --filter @registro/api exec vitest run src/student-plans src/register src/today`.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — PFP degli studenti-atleti: riconoscimento, tutor e motivo sportivo (PLAN-8)

Il PFP è un tipo nuovo di piano (`pfp` in `student_plan_kind`): stesse versioni, approvazione
del consiglio di classe e firma della famiglia del PFI, nessun dato sanitario, lo legge e lo
firma anche lo studente. Si scrive solo per uno studente che la presidenza ha riconosciuto
studente-atleta per l'anno (`student_athletes`): disciplina, livello, tutor scolastico (docente
della classe, come il tutor del PFI) e tutor sportivo esterno con nome e società soltanto, senza
account né accesso al registro (minimizzazione). Le misure (assenze per gare e allenamenti,
verifiche programmate, didattica a distanza) sono sezioni del PFP scritte dal consiglio, non
misure compensative o dispensative.
Le scelte che dipendono dalla nota annuale del Ministero o dal collegio sono della scuola
(`GET/POST school/student-athlete-settings`, blocco in Parametri): i livelli sportivi accettati (il
registro ne suggerisce cinque), se il motivo sportivo della giustificazione è solo per gli
studenti-atleti riconosciuti (predefinito sì) e per quali motivi si propone la deroga al
coordinatore (predefinito: la gara, non l'allenamento). La deroga resta una decisione del
coordinatore o della presidenza nell'accettazione, come prima.
```

## Riga per `docs/devlog.md`

```md
- 8/11 — PLAN-8: PFP degli studenti-atleti (tipo `pfp`, `student_athletes` con tutor scolastico e sportivo esterno, `/studenti-atleti` come i tutorati PFI, stato del PFP nell'elenco), motivo sportivo della giustificazione (`motive`) con deroga proposta al coordinatore, scelte della scuola in Parametri (livelli, motivo solo per riconosciuti, motivi in deroga). Test di dominio verdi; test RLS ed e2e scritti, da far girare con il database (migrazioni in `INTEGRATION-NOTES.md`).
```

## Da verificare

- **Sezioni del PFP** (`packages/domain/src/student-plans.ts` › `PFP_SECTIONS`): ricavate dal
  modello del programma «Studenti-atleti di alto livello»; confrontarle con il modello della nota
  ministeriale dell'anno. Le chiavi sono API pubblica: si aggiungono, non si rinominano.
- **Livelli sportivi suggeriti** (`DEFAULT_SPORT_LEVELS`): sono un punto di partenza, non il testo
  della nota; la scuola li cambia in Parametri. Verificare con il DS e la nota dell'anno.
- **Firma del tutor sportivo**: la nota prevede che il PFP lo firmino scuola, famiglia e tutor
  sportivo; il tutor sportivo non ha accesso, quindi la sua firma resta sul documento cartaceo o
  sulla piattaforma ministeriale. Se serve registrarla (data, su carta), è una scheda nuova.
- **Firma dello studente**: lo studente può firmare il proprio PFP come il PFI
  (`sharedWithStudent`). Verificare se basta la firma della famiglia per il minorenne.
- **Scadenza del PFP**: nessuna scadenza in `planMilestones` (la data la fissa la nota
  dell'anno); se la scuola la vuole tra le scadenze, va aggiunta come le altre (`schools.*_due_on`).
- **Deroga**: le deroghe al limite di assenze le delibera il collegio (DPR 122/2009, art. 14,
  c. 7); il registro propone solo la casella spuntata al coordinatore per i motivi scelti.
- **Modulo della famiglia**: il motivo sportivo compare nel modulo di giustificazione se lo
  studente ha un riconoscimento non annullato (di qualunque anno); l'API controlla comunque l'anno
  della data dell'assenza.
- **Motivi fissi nel modulo** (`REASONS` in `apps/web/src/components/family.tsx`: «Salute»,
  «Motivi di famiglia», …) restano scritti nel codice, come prima: è una scelta della scuola da
  portare in un parametro (scheda nuova, fuori da PLAN-8).
- Caricamento sulla piattaforma ministeriale: fuori dal registro, come dice la scheda.
