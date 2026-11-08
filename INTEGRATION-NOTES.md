# TXT-1: note per l'integrazione

Branch card/txt-1. Nessuna migrazione generata (vincolo del compito): va generata
dall'integratore dallo schema Drizzle (`pnpm --filter @registro/db db:generate`), confrontata
con lo SQL qui sotto, e seguita da una migrazione RLS a mano come
`packages/db/drizzle/0142_availability_types_rls.sql`.

## SQL necessario

Migrazione dello schema (quella di drizzle-kit deve dire questo, in sostanza):

```sql
CREATE TYPE "public"."textbook_format" AS ENUM('print_with_digital', 'mixed', 'digital');--> statement-breakpoint
ALTER TYPE "public"."deliberation_link_kind" ADD VALUE 'textbook_cap_motivation';--> statement-breakpoint
ALTER TABLE "textbook_adoptions" ADD COLUMN "format" "textbook_format" DEFAULT 'print_with_digital' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_mixed_reduction_percent" smallint DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_digital_reduction_percent" smallint DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_reductions_check" CHECK ("schools"."textbook_mixed_reduction_percent" between 0 and 100 and "schools"."textbook_digital_reduction_percent" between 0 and 100);--> statement-breakpoint
CREATE TABLE "textbook_cap_motivations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"level" smallint NOT NULL,
	"course_id" text,
	"motivation" text NOT NULL,
	"reference" text NOT NULL,
	"deliberation_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_cap_motivations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_cap_motivations_level_check" CHECK ("textbook_cap_motivations"."level" between 1 and 5)
);--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_course_fk" FOREIGN KEY ("school_id","course_id") REFERENCES "public"."courses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_cap_motivations" ADD CONSTRAINT "textbook_cap_motivations_deliberation_fk" FOREIGN KEY ("school_id","deliberation_id") REFERENCES "public"."deliberations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_cap_motivations_unique" ON "textbook_cap_motivations" USING btree ("school_id","school_year_id","level",coalesce("course_id", '')) WHERE "textbook_cap_motivations"."cancelled_at" is null;
```

Nota: `ALTER TYPE … ADD VALUE` non si usa nella stessa transazione in cui il valore nuovo viene
adoperato; qui nessuna istruzione lo usa, quindi va bene (controllare come drizzle-kit l'ha
scritto per le aggiunte precedenti di valori enumerati).

Migrazione RLS e grant (a mano):

```sql
-- RLS and grants for the motivated deliberations of the textbook caps (TXT-1): recorded by the
-- presidenza, annulled with a reason, never rewritten nor deleted. The format of a book is set
-- when proposed and not changed afterwards; the reductions of the cap are columns of schools.
SELECT registro_enable_tenant_rls('textbook_cap_motivations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON textbook_cap_motivations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON textbook_cap_motivations TO registro_app;--> statement-breakpoint
GRANT UPDATE (textbook_mixed_reduction_percent, textbook_digital_reduction_percent) ON schools TO registro_app;
```

Controllare: se `textbook_adoptions` ha grant di `INSERT` per colonna (e non sull'intera
tabella), aggiungere `format` all'`INSERT`; la colonna non va in `UPDATE`.

## Test da lanciare con il database

- `packages/db/src/textbooks.test.ts`: due casi nuovi (formato di default e riduzioni con il loro
  vincolo; delibera motivata unica per anno e indirizzo, solo annullata, mai riscritta né
  cancellata, invisibile all'altra scuola).
- `apps/api/src/textbooks/textbooks.e2e.test.ts`: aggiornati i due `toEqual` (impostazioni e
  prospetto) e un `describe` nuovo (riduzione per formato, delibera motivata, CSV, annullamento).
- `packages/db/src/core-model.test.ts` controlla da solo la RLS della tabella nuova.

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Formato dei libri e tetto ridotto: scelte della scuola (TXT-1)

Ogni adozione ha il formato del DM 781/2013: cartaceo con contenuti digitali (tipo a, il valore
di partenza e quello delle adozioni già registrate), misto (tipo b), solo digitale (tipo c). Il
tetto della classe si abbassa della riduzione «misto» quando tutti i libri obbligatori sono misti
o digitali, della riduzione «digitale» quando sono tutti solo digitali; basta un cartaceo per
tenere il tetto pieno. Le due riduzioni (10% e 30% all'inizio) sono parametri della scuola
(`schools.textbook_mixed_reduction_percent`, `textbook_digital_reduction_percent`, nel gruppo
`TEXTBOOK_CAPS`), perché la norma va verificata anno per anno. Lo sforamento oltre il tetto è
coperto solo da una delibera motivata del collegio registrata per anno di corso e indirizzo (o per
tutto l'anno di corso), e solo entro la tolleranza della scuola: oltre, il prospetto dice «oltre
lo sforamento ammesso» qualunque cosa deliberi il collegio. La delibera motivata è un atto: si
annulla con motivo, non si riscrive. Il prospetto si scarica in CSV e si allega al verbale.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — TXT-1: formato dei libri (cartaceo con digitale, misto, solo digitale) e tetto
  ridotto per formato con le riduzioni della scuola (10% e 30% all'inizio); prospetto per anno di
  corso e indirizzo con spesa, tetto applicato, sforamento ed esito, in CSV da allegare alla
  delibera; delibera motivata del collegio per anno e indirizzo (`textbook_cap_motivations`,
  annullabile). Test di dominio, db ed e2e; migrazione da generare (INTEGRATION-NOTES).
```

## Da verificare

- Le riduzioni del tetto per formato (DM 781/2013, art. 3 e allegato; note successive sui tetti)
  e se valgono ancora per l'anno in corso: 10% se tutti i testi sono in versione mista, 30% se
  tutti in versione digitale. Sono parametri della scuola, quindi correggibili senza codice.
- Una classe con libri misti e solo digitali insieme: il registro applica la riduzione «misto»
  (la più prudente per le famiglie); verificare se la norma la prevede così.
- La tolleranza del 10% con delibera motivata: è già un parametro della scuola (TXB-1).

## Aperto

- I tetti ministeriali cambiano anche per indirizzo (liceo, tecnico, professionale, e dentro
  ciascuno): oggi la scuola ne ha uno per anno di corso. Un tetto per indirizzo vorrebbe una
  tabella per scuola (anno di corso × indirizzo) o una colonna su `courses`: nuova scheda.
- Il prospetto si scarica in CSV e si allega a mano al verbale della seduta; non c'è ancora un
  allegato della delibera (`ATTACHMENT_OWNER_KINDS` non ha `deliberation`).
- Il prezzo resta facoltativo nell'API (per compatibilità); la webapp lo chiede sempre e il
  prospetto conta i libri senza prezzo.
- Il formato non si cambia dopo la proposta: si ritira e si ripropone.
