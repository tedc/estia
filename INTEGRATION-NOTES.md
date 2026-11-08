# PLAN-6: note per l'integrazione

Ramo card/plan-6. Nessun database toccato, nessuna migrazione generata: va generata dallo schema
Drizzle (`pnpm --filter @registro/db db:generate`) e confrontata con l'SQL qui sotto, poi la
migrazione RLS scritta a mano.

## SQL atteso

Migrazione 1 (generata, `0194_plan_deadline_reminders.sql` o il numero libero):

```sql
ALTER TYPE "public"."notification_kind" ADD VALUE 'plan_deadline';--> statement-breakpoint
CREATE TABLE "plan_deadline_reminders" (
  "id" text PRIMARY KEY NOT NULL,
  "school_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "student_id" text NOT NULL,
  "school_year_id" text NOT NULL,
  "kind" "student_plan_kind" NOT NULL,
  "stage" "plan_approval_stage" NOT NULL,
  "due_on" date NOT NULL,
  CONSTRAINT "plan_deadline_reminders_school_id_id_unique" UNIQUE("school_id","id"),
  CONSTRAINT "plan_deadline_reminders_unique" UNIQUE("school_id","student_id","school_year_id","kind","stage","due_on")
);--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_reminder_days" smallint DEFAULT 14;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "plan_reminder_to" text[] DEFAULT '{inclusion_referent,coordinator}' NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_deadline_reminders" ADD CONSTRAINT "plan_deadline_reminders_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_plan_reminder_check" CHECK (("schools"."plan_reminder_days" is null or "schools"."plan_reminder_days" between 0 and 120) and "schools"."plan_reminder_to" <@ '{inclusion_referent,coordinator,pfi_tutor,principal}'::text[]);
```

`ALTER TYPE … ADD VALUE` non si usa nella stessa transazione in cui è aggiunto: come 0177, va
bene perché la migrazione non lo usa.

Migrazione 2 (a mano, `…_plan_deadline_reminders_rls.sql`, sul modello di 0142):

```sql
-- RLS and grants for the reminders of the plan deadlines (PLAN-6): one row per deadline,
-- written once and never changed (who was told is in notification_outbox). The school's days
-- and recipients are two columns of schools. The worker lists the schools with a year running.
SELECT registro_enable_tenant_rls('plan_deadline_reminders'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON plan_deadline_reminders TO registro_app;--> statement-breakpoint
GRANT UPDATE (plan_reminder_days, plan_reminder_to) ON schools TO registro_app;--> statement-breakpoint
CREATE FUNCTION registro_schools_with_running_year(p_day date)
RETURNS SETOF text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT DISTINCT y.school_id FROM school_years y
  WHERE y.starts_on <= p_day AND y.ends_on >= p_day
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION registro_schools_with_running_year(date) FROM PUBLIC;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION registro_schools_with_running_year(date) TO registro_app;
```

Senza la funzione il worker fallisce il giro (errore nel log, riprova al giro dopo) ma le
consegne restano: va nella stessa migrazione. Nessuna UPDATE né DELETE su
`plan_deadline_reminders` per `registro_app` (lo verifica `packages/db/src/plan-deadline-reminders.test.ts`).
`ON CONFLICT DO NOTHING` basta l'INSERT; `RETURNING` usa il SELECT già concesso.

## Test da far girare con il database

- `packages/db/src/plan-deadline-reminders.test.ts` (RLS, una volta per scadenza, niente
  modifica né cancellazione, check su `schools`).
- `apps/api/src/student-plans/plan-6.e2e.test.ts` (tolto lo skip; in più: le impostazioni, il 403
  al referente in scrittura, «nessun promemoria», il giro del worker che non rimanda).
- `apps/api/src/student-plans/plan-cycle.e2e.test.ts` deve restare verde (`deadlineStatus`
  è stato spostato in `plan-deadlines.ts › deadlineRows` senza cambiare il comportamento).
- `apps/web/e2e/admin.e2e.ts` › «promemoria delle scadenze dei piani».

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Promemoria delle scadenze dei piani (PLAN-6)

Prima di una scadenza di PEI, PDP o PFI ancora aperta (nessuna approvazione della fase) parte
una notifica di tipo nuovo `plan_deadline`, una volta sola per scadenza: lo ricorda la tabella
`plan_deadline_reminders` (studente, anno, tipo, fase, data), solo aggiunta. Una scadenza che la
scuola sposta è un'altra data e ha il suo promemoria. Quanti giorni prima e a chi lo decide la
scuola, in Parametri: `schools.plan_reminder_days` (14 all'inizio, 0 = il giorno stesso, `null` =
nessun promemoria) e `plan_reminder_to` tra referente per l'inclusione (solo PEI e PDP, come per
l'elenco delle scadenze), coordinatore della classe, tutor del PFI (solo PFI) e dirigente;
all'inizio referente e coordinatore. Mai alla famiglia, mai il contenuto del piano. Arriva solo
sui canali dove la persona riceve subito (`remind()`, come il promemoria dei colloqui): nel
riepilogo della sera potrebbe arrivare tardi. Lo stesso caso d'uso gira ogni giorno nel worker
(audit `system`) e a richiesta della presidenza (`POST /plan-deadlines/reminders`). Se per una
scadenza non c'è ancora nessuno da avvisare (nessun coordinatore, nessun referente) non si
registra e si riprova il giorno dopo. Da verificare con la scuola: i 14 giorni e i destinatari
di partenza.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — PLAN-6: promemoria delle scadenze di PEI, PDP e PFI. `reminderDue`/`reminderRecipientsFor`
  nel dominio, tipo di notifica `plan_deadline`, tabella `plan_deadline_reminders` (una volta per
  scadenza), `schools.plan_reminder_days` (14) e `plan_reminder_to` (referente, coordinatore) in
  `GET`/`POST /school/plan-deadlines`, `POST /plan-deadlines/reminders` (presidenza) e giro
  quotidiano del worker (`apps/api/src/worker/plan-reminders.ts`); blocco in Parametri. Test:
  3 di dominio, 3 RLS, 2 e2e API, 1 e2e web (da far girare con il database). Migrazione da
  generare (vedi INTEGRATION-NOTES del ramo).
```

## Rimasto aperto / da verificare

- **Da verificare**: 14 giorni prima e «referente + coordinatore» sono proposte del registro, non
  norme; la scuola li cambia in Parametri.
- **Da verificare**: il referente per l'inclusione è avvisato per tutti i PEI e PDP della
  scuola; se una scuola ha più referenti (per plesso) li avvisa tutti. Un filtro per plesso è
  una scheda a parte.
- Il worker fa il giro una volta al giorno per processo, al primo giro dopo la mezzanotte
  italiana; più worker insieme non mandano due volte (vincolo unico e `ON CONFLICT DO NOTHING`).
  Un'ora del giorno scelta dalla scuola sarebbe un'altra scheda.
- La web non ha ancora una schermata dell'elenco `GET /plan-deadlines`: il pulsante «Manda ora i
  promemoria» sta nel blocco di Parametri.
- `docs/gaps.md`: togliere PLAN-6 dall'indice.
