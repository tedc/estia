# REC-2: note per l'integrazione

Branch card/rec-2. Rinuncia formale ai corsi di recupero (O.M. 92/2007, art. 7): tabella
`recovery_opt_outs`, due colonne nuove di `schools`, gruppo di parametri `recovery-opt-out`.
Nessuna migrazione generata (vincolo del compito): va generata dallo schema Drizzle
(`packages/db/src/schema/scrutiny.ts`, `packages/db/src/schema/schools.ts`) e confrontata con
lo SQL qui sotto. Numeri suggeriti: `0182_recovery_opt_outs.sql`, `0183_recovery_opt_outs_rls.sql`.

## SQL atteso

```sql
-- 0182_recovery_opt_outs.sql
CREATE TABLE "recovery_opt_outs" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"debt_id" text NOT NULL,
	"declared_on" date NOT NULL,
	"declarer" text NOT NULL,
	"declared_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "recovery_opt_outs_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "recovery_opt_outs_declarer_check" CHECK ("recovery_opt_outs"."declarer" in ('guardian', 'student', 'office'))
);
--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_declared_by_users_id_fk" FOREIGN KEY ("declared_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_debt_fk" FOREIGN KEY ("school_id","debt_id") REFERENCES "public"."scrutiny_debts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recovery_opt_outs_debt_unique" ON "recovery_opt_outs" USING btree ("debt_id") WHERE "recovery_opt_outs"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "recovery_opt_out_by_adult_student" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "recovery_opt_out_deadline_days" smallint;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_recovery_opt_out_deadline_check" CHECK ("schools"."recovery_opt_out_deadline_days" is null or "schools"."recovery_opt_out_deadline_days" between 1 and 120);
```

```sql
-- 0183_recovery_opt_outs_rls.sql
-- RLS and grants for the declarations of not using the recovery course (REC-2, 0182): an act,
-- inserted and read, cancelled once with a reason, never edited nor deleted. The school's rules
-- are two columns of schools, changed by the presidenza.
SELECT registro_enable_tenant_rls('recovery_opt_outs'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON recovery_opt_outs TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON recovery_opt_outs TO registro_app;--> statement-breakpoint
CREATE TRIGGER guard_cancellation BEFORE UPDATE OF cancelled_at, cancelled_by, cancellation_reason
ON recovery_opt_outs FOR EACH ROW EXECUTE FUNCTION registro_guard_cancellation();--> statement-breakpoint
GRANT UPDATE (recovery_opt_out_by_adult_student, recovery_opt_out_deadline_days) ON schools TO registro_app;
```

Test da far girare con il database: `packages/db/src/recovery-opt-outs.test.ts`,
`apps/api/src/support/rec-2.e2e.test.ts` (non più saltato), `support.e2e.test.ts`,
`families.e2e.test.ts`, `apps/api/src/school-settings/criteria.e2e.test.ts` (riga `recovery-opt-out-settings`),
e il Playwright `apps/web/e2e/admin.e2e.ts` › «la presidenza sceglie le regole della rinuncia».

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Rinuncia ai corsi di recupero: un atto per carenza, regole della scuola (REC-2)

La dichiarazione della famiglia di non avvalersi del corso di recupero organizzato dalla scuola
(O.M. 92/2007, art. 7) è un atto: `recovery_opt_outs`, una valida per carenza, con data, chi l'ha
presentata (`guardian`, `student` maggiorenne, `office` per una consegnata su carta) e
`declared_by`; si ritira annullandola con un motivo, chi l'ha presentata o la segreteria. La
presentano il genitore che può agire sulla carriera (stessa regola di `relationToStudent`, quindi
mai l'escluso dal giudice, il genitore del maggiorenne solo se la scuola glielo lascia vedere), la
segreteria per una su carta, lo studente maggiorenne se la scuola lo ammette; mai un docente. La
data non è futura e non precede la chiusura dello scrutinio. Finché la dichiarazione vale, la
carenza non si iscrive al corso (`debt_opted_out`); lo studente sostiene comunque la prova.
Parametri della scuola (`GET`/`POST school/recovery-opt-out-settings`): `adultStudentDeclares`
(sì all'inizio) e `deadlineDays`, entro quanti giorni dalla chiusura dello scrutinio finale
(nessun termine all'inizio). Da verificare: la forma della dichiarazione richiesta dall'O.M.
92/2007, art. 7 (basta una dichiarazione nel registro con data e autore, o serve un modulo
firmato e protocollato?), se lo studente maggiorenne possa dichiarare da sé e se un termine sia
d'uso o previsto.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — REC-2: rinuncia formale ai corsi di recupero. `POST scrutiny-debts/:id/opt-out`
  (genitore, studente maggiorenne se la scuola lo ammette, segreteria su carta),
  `POST recovery-opt-outs/:id/cancel`; `optedOut` nei candidati del corso e in
  `GET students/:id/debts`; iscrizione rifiutata con `debt_opted_out`. Parametri
  `GET`/`POST school/recovery-opt-out-settings` (maggiorenne, termine in giorni). Web: carenze con la
  dichiarazione in `famiglia/[sid]/corsi`, rinunce e registrazione su carta in `recupero`,
  blocco in `apps/web/src/app/(app)/segreteria/parametri`. Tabella `recovery_opt_outs` e due colonne di `schools`:
  migrazione da generare (INTEGRATION-NOTES.md). Spec REC-2 tolta dallo skip.
```

## Da verificare

- **Forma della dichiarazione** (O.M. 92/2007, art. 7): il registro tiene data, autore e chi
  (genitore, studente, segreteria). Se servisse un modulo firmato o il protocollo, è un passo in
  più (allegato o protocollazione come per altri atti), non coperto qui.
- **Studente maggiorenne**: dichiara da sé per impostazione (`adultStudentDeclares: true`);
  la scuola può spegnerlo.
- **Termine**: nessuno per impostazione; la scuola può fissarne uno (1–120 giorni dalla chiusura
  dello scrutinio finale). La segreteria registra una dichiarazione su carta con la sua data, che
  deve comunque stare nel termine.
- **Quale genitore**: chi può vedere la carriera (`relationToStudent`, area `record`), non l'area
  `justify` delle giustificazioni. Da confermare con la scuola.

## Lasciato aperto

- Nessuna notifica al docente del corso o al coordinatore quando la famiglia dichiara.
- Se lo studente è già iscritto al corso per quella carenza, la dichiarazione è accettata ma non
  lo ritira dal corso: il ritiro resta un'azione del docente o della segreteria.
- Lo spec della scheda datava la dichiarazione 2027-06-15 mentre lo scrutinio del test si chiude
  oggi: una dichiarazione non può essere futura (`declared_in_future`), quindi il test usa la
  data di oggi (spiegato nel commit e nel commento del test).
