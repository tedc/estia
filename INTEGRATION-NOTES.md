# FAM-1 — note per chi integra

Ramo card/fam-1. Lo studente maggiorenne sceglie, voce per voce, che cosa vedono i genitori;
la scuola decide se farlo scegliere (`schools.adult_students_choose`, sì all'inizio).

## Migrazione (da generare con `pnpm db:generate`, poi rivedere)

Lo schema Drizzle è già cambiato (`packages/db/src/schema/people.ts` › `adultStudentConsents`,
`packages/db/src/schema/schools.ts` › `adultStudentsChoose`). Il SQL atteso, in due file come
0141/0142 (numeri dopo l'ultima migrazione unita, oggi 0166):

```sql
-- 0167_adult_student_consents.sql
CREATE TABLE "adult_student_consents" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"record" boolean NOT NULL,
	"communications" boolean NOT NULL,
	"decided_by" text NOT NULL,
	CONSTRAINT "adult_student_consents_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_students_choose" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adult_student_consents" ADD CONSTRAINT "adult_student_consents_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adult_student_consents_student_idx" ON "adult_student_consents" USING btree ("student_id","created_at");
```

```sql
-- 0168_adult_student_consents_rls.sql
-- RLS and grants for the choices of students of age about their guardians (0167): an act, only
-- appended; the latest one stands. Whether students choose is a column of schools.
SELECT registro_enable_tenant_rls('adult_student_consents'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON adult_student_consents TO registro_app;--> statement-breakpoint
GRANT UPDATE (adult_students_choose) ON schools TO registro_app;
```

Niente `GRANT UPDATE` né `DELETE` sulla tabella: la scelta non si modifica, se ne aggiunge una
nuova. Il nome esatto dei vincoli lo dà `drizzle-kit generate`: confrontalo con quello sopra
(il test `packages/db/src/adult-student-consents.test.ts` cerca `adult_student_consents_student_fk`).

## Da far girare con il database di test

- `packages/db/src/adult-student-consents.test.ts` (RLS, niente update/delete, vincolo di scuola).
- `apps/api/src/families/fam-1.e2e.test.ts` (tolto lo skip, aggiunti 4 casi: stato per lo
  studente, scelta nuova che sostituisce, scuola che non fa scegliere, minorenne).
- `apps/api/src/families/families.e2e.test.ts`: l'atteso di `GET school/guardian-settings` ha in
  più `adultStudentsChoose: true` (campo nuovo nella risposta).
- Restano da tenere verdi: `apps/api/src/worker/deliver.e2e.test.ts` (`recipient_no_longer_allowed`).
- Web: `apps/web/e2e/family.e2e.ts` › «studente» (Luca, minorenne nella scuola di prova).

## Voce per `docs/decisions.md`

```md
### 2026-11-08 — Lo studente maggiorenne sceglie che cosa vedono i genitori (FAM-1)

Da maggiorenne lo studente decide, voce per voce, se i genitori vedono ancora il registro (voti,
assenze, note, documenti e colloqui) e se ricevono le comunicazioni della scuola. La scelta è un
atto: ogni scelta è una riga nuova di `adult_student_consents`, vale l'ultima, le precedenti
restano (mai modificate né cancellate). Sceglie solo lo studente con il suo accesso, mai un
genitore né la segreteria per lui. Finché non sceglie vale la regola della scuola
(`adult_guardian_access`). Passa tutto da `guardianMay` (`packages/domain/src/guardianship.ts`),
quindi da `guardianMayAct`/`guardedStudents`/`communicationGuardians`: ogni modulo la segue.
Giustificare resta una scelta della scuola (`adult_guardians_can_justify`), ma se lo studente
toglie il registro ai genitori toglie anche le giustificazioni (giustificare vuol dire vedere le
assenze). Le deleghe al ritiro restano solo per i minorenni. Una tutela esclusa dal giudice resta
esclusa, qualunque cosa scelga lo studente.

Scelta della scuola: `adult_students_choose` (sì all'inizio), in «Parametri» › «Studenti
maggiorenni». Se la scuola la spegne, vale di nuovo la sua regola per tutti; le scelte già fatte
restano registrate e tornano a valere se la riaccende.

Da verificare: GDPR art. 8 e l'età dalla quale lo studente decide sui suoi dati scolastici (qui la
maggiore età, 18 anni, c.c. art. 2); se una scuola possa davvero non far scegliere lo studente
maggiorenne (per ora è un parametro, con il sì all'inizio); se servano altre voci separate (per
esempio le assenze separate dai voti, o i colloqui separati dal registro).
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — FAM-1: lo studente maggiorenne sceglie per voce (registro, comunicazioni) che cosa
  vedono i genitori; `adult_student_consents` (vale l'ultima, solo in aggiunta),
  `GET`/`POST students/:id/guardian-consent`, `studentConsent` in `GET students/:id/guardians`,
  parametro della scuola `adult_students_choose` (sì), pagina `famiglia/[sid]/genitori`; 2 test di
  dominio, 1 suite RLS e 4 casi e2e nuovi (saltati senza database). Serve la migrazione 0167/0168.
```

## Aperto

- `docs/gaps.md`: chiudere FAM-1.
- Le voci sono due (`record`, `communications`): se una scuola o il garante chiedono voci più
  fini, si aggiungono colonne (valori additivi, l'API resta compatibile).
- La segreteria vede la scelta in vigore nella scheda dello studente; lo storico completo è in
  `GET students/:id/guardian-consent` (anche per l'amministrazione), non ancora mostrato in web
  per la segreteria.
- Nessuna notifica ai genitori quando lo studente cambia la scelta: da decidere (privacy dello
  studente contro trasparenza verso la famiglia).
