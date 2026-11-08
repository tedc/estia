# Integration notes — REG-3 (branch «card/reg-3»)

Not committed to `packages/db/drizzle/`: the integrator generates the migration (one at a time)
from the Drizzle schema, reviews it against the SQL below, then removes this file.

## Migration needed

Schema changes (TS only): `packages/db/src/schema/schools.ts` (`topicCorrectionDays` +
`schools_topic_correction_days_check`) and `packages/db/src/schema/register.ts` (new table
`lessonTopicRevisions`). New id prefix `ltr` (`lessonTopicRevision`) in `packages/domain/src/ids.ts`.

Expected SQL from `drizzle-kit generate` (e.g. `0167_lesson_topic_revisions.sql`; numbers after
the last merged migration):

```sql
CREATE TABLE "lesson_topic_revisions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lesson_id" text NOT NULL,
	"previous_topic" text NOT NULL,
	"revised_by" text NOT NULL,
	"revised_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lesson_topic_revisions_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "topic_correction_days" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_revised_by_users_id_fk" FOREIGN KEY ("revised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_topic_revisions" ADD CONSTRAINT "lesson_topic_revisions_lesson_fk" FOREIGN KEY ("school_id","lesson_id") REFERENCES "public"."lessons"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lesson_topic_revisions_lesson_idx" ON "lesson_topic_revisions" USING btree ("lesson_id","revised_at");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_topic_correction_days_check" CHECK ("schools"."topic_correction_days" between 0 and 30);
```

RLS, grants and guard (hand-written, e.g. `0168_lesson_topic_revisions_rls.sql`, modelled on
`0142_availability_types_rls.sql` and on the act guards of `0003_core_rls.sql`):

```sql
-- REG-3: the topic of a lesson is corrected by who signed it, within the school's window
-- (schools.topic_correction_days, 0 = the day of the lesson). The text replaced stays in
-- lesson_topic_revisions, insert-only: no UPDATE, no DELETE. lessons gets UPDATE on topic only.
SELECT registro_enable_tenant_rls('lesson_topic_revisions'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON lesson_topic_revisions TO registro_app;--> statement-breakpoint
GRANT UPDATE (topic) ON lessons TO registro_app;--> statement-breakpoint
GRANT UPDATE (topic_correction_days) ON schools TO registro_app;--> statement-breakpoint

-- A topic changes only with its previous text kept in the same transaction (revised_at = now(),
-- the start of the transaction), and never on a cancelled lesson.
CREATE FUNCTION registro_guard_topic_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'lesson cancelled: its topic is not corrected' USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM lesson_topic_revisions r
    WHERE r.school_id = OLD.school_id AND r.lesson_id = OLD.id
      AND r.previous_topic = OLD.topic AND r.revised_at = now()
  ) THEN
    RAISE EXCEPTION 'topic changed without keeping the previous topic' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER guard_topic_revision BEFORE UPDATE OF topic ON lessons
FOR EACH ROW WHEN (OLD.topic IS DISTINCT FROM NEW.topic)
EXECUTE FUNCTION registro_guard_topic_revision();
```

`packages/db/src/lesson-topic-revisions.test.ts` expects the guard's message to match
`/previous topic/` and the check name `schools_topic_correction_days_check`; the service
(`RegisterService.correctTopic`) inserts the revision first, then updates `lessons.topic`, in one
`actions.write` transaction with the `audit_log` row (`lesson.correct_topic`, details
`{ previousTopic, topic }`). `core-model.test.ts` fails until the RLS migration is applied.

Then run in dev with a test database: `packages/db/src/lesson-topic-revisions.test.ts`,
`packages/db/src/core-model.test.ts`, `apps/api/src/register/reg-3.e2e.test.ts` (skip removed),
`apps/api/src/register/register.e2e.test.ts` (`not_your_class`, `not_your_lesson` stay green),
`apps/api/src/school-settings/criteria.e2e.test.ts` (new `register-settings` group), and the web
e2e `apps/web/e2e/register.e2e.ts` (5ª ora: «Correggi») and `apps/web/e2e/admin.e2e.ts`
(«parametri: … si corregge l’argomento»).

## docs/decisions.md entry

```md
### 2026-11-08 — L'argomento della lezione si corregge con traccia, entro i giorni scelti dalla scuola (REG-3)

Correggere sì: un refuso nell'argomento non deve costringere ad annullare la lezione. Corregge
solo chi ha una firma valida sull'ora (`not_your_lesson`, 403; anche la presidenza, che per
cambiare un atto di un altro lo annulla), solo un testo diverso (`topic_unchanged`, 422), solo
entro la finestra della scuola (`topic_correction_closed`, 422): `schools.topic_correction_days`,
0–30 giorni dopo la lezione, 0 all'inizio (solo il giorno della lezione, come chiedeva la scheda),
`GET`/`POST /school/register-settings`, presidenza, in «Parametri della scuola». Si corregge solo
l'argomento: compiti, materia, ora e firme restano atti che si annullano e si riscrivono.
L'atto non si perde: `lessons.topic` tiene il testo in vigore (così programma svolto, documenti e
scheda dello studente leggono come prima) e ogni testo sostituito resta in
`lesson_topic_revisions` (solo in aggiunta: testo precedente, chi, quando), restituito in
`topicHistory` dalla versione più vecchia; un trigger rifiuta un nuovo argomento senza la sua
versione precedente scritta nella stessa transazione. `topicCorrectableUntil` dice al client fino
a quando la correzione è aperta; decide sempre l'API. Ogni correzione è in `audit_log`
(`lesson.correct_topic`, con il testo prima e dopo).
```

## docs/devlog.md line

```md
- 2026-11-08 — feat: REG-3 correzione tracciata dell'argomento (`POST /lessons/:id/topic`, `lesson_topic_revisions` solo in aggiunta, `topicHistory` e `topicCorrectableUntil` in `GET classes/:id/lessons`), finestra della scuola `schools.topic_correction_days` (`GET`/`POST /school/register-settings`, blocco «Correzione degli argomenti» in `/segreteria/parametri`), «Correggi» e «Corretto (n versioni precedenti)» nell'ora del registro di classe. Test: 5 di dominio (`checkTopicCorrection`), 4 db e 5 e2e `reg-3` (saltati senza database), `register-settings` in `criteria.e2e`, 2 e2e web. Migrazione da generare (tabella + grant + trigger).
```

## docs/gaps.md

Mark REG-3 done (card already says «Fatto il 8/11»).

## Da verificare

- **Finestra di correzione**: 0 giorni (solo il giorno della lezione) è il valore iniziale preso
  dalla scheda; nessuna norma letta qui fissa un termine per correggere il registro di classe.
  Se il regolamento d'istituto o la conservazione dei documenti informatici (registro come atto
  pubblico) impongono altro, la scuola cambia `topicCorrectionDays`; il massimo di 30 è una scelta
  prudente del registro, da confermare.
- **Chi corregge**: solo chi ha firmato (come dice la scheda). Se una scuola volesse che anche la
  presidenza o un cofirmatario correggano, è un parametro in più dello stesso gruppo
  `REGISTER` (`apps/api/src/school-settings/criteria.ts`); oggi un cofirmatario con firma valida
  può già correggere.

## Left open

- The family and student views (`famiglia/[sid]`, `GET students/:id/overview`) show the current
  topic only, not the history: the history is for the staff of the class register.
- The guard trigger compares `revised_at = now()`: a correction and its revision must be in one
  transaction (they are). Two corrections of the same lesson in one transaction would both pass;
  the API never does that.
