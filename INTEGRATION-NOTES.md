# REG-9: note per l'integrazione (branch card/reg-9)

Le assenze di uno studente nelle ore di una materia («Nelle mie ore»). Nessuna tabella nuova: il
conteggio si ricava da lezioni, assenze, fuori classe e uscite. Servono tre colonne di `schools`.

## Migrazione da generare (SQL rivisto, solo additivo)

Lo schema Drizzle è già in `packages/db/src/schema/schools.ts`. Generare con `pnpm db:generate`
(nomi indicativi `0279_subject_absences.sql` e `0280_subject_absences_grants.sql`) e controllare che
il SQL sia questo:

```sql
ALTER TABLE "schools" ADD COLUMN "subject_absence_whole_from_minutes" smallint;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "subject_absence_short_counts" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "report_card_subject_absences" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_subject_absence_whole_from_check" CHECK ("schools"."subject_absence_whole_from_minutes" is null or "schools"."subject_absence_whole_from_minutes" between 1 and 120);
```

```sql
-- Grants for how the absences in the lessons of a subject count (0279, REG-9): changed by the
-- presidenza (school.subject_absence_settings in audit_log). No new table: schools already has
-- its RLS; only the column grants are new.
GRANT UPDATE (subject_absence_whole_from_minutes, subject_absence_short_counts, report_card_subject_absences) ON schools TO registro_app;
```

Nessun `registro_enable_tenant_rls`: non ci sono tabelle nuove. Nessun `GRANT SELECT, INSERT` nuovo:
`schools` è già leggibile da `registro_app`.

## Test da lanciare con il database di prova

- `apps/api/src/subject-absences/reg-9.e2e.test.ts` (conteggio del docente, materie degli altri,
  segreteria, famiglia 403, periodo, numero della classe, scelta della scuola con la soglia).
- `apps/web/e2e/teacher.e2e.ts` › «dalla scheda dello studente vede le assenze nelle sue ore».
- I test e2e già esistenti della pagella (`apps/api/src/scrutiny/*.e2e.test.ts`): la pagella ora ha
  `subjects[].absentMinutes`; se un test confronta `subjects` con `toEqual` esatto va aggiornato.
- `packages/client/src/paths.ts` è rigenerato (`pnpm --filter @registro/client generate`).

## Voce per `docs/decisions.md`

```markdown
### 2026-11-08 — Le assenze nelle ore di una materia (REG-9)

Chiesto dall'umano: il docente vede con semplicità le assenze di uno studente nelle proprie ore.
Il conteggio è una funzione pura del dominio (`subjectAbsences`, `packages/domain/src/subject-absences.ts`)
sulle lezioni della materia nella classe, non una tabella: per ogni lezione non annullata, per il
gruppo dello studente e mentre è iscritto, lo studente è assente tutta l'ora con l'assenza del giorno
o l'assenza oraria in quell'ora; fuori classe per un'attività della scuola (PCTO, uscita) è presente;
un'entrata posticipata o un'uscita anticipata costano i minuti prima o dopo l'orario (con l'orario
delle campanelle) o, senza orario, le ore intere prima dell'ora di entrata o dall'ora di uscita.
«Le mie ore» sono le lezioni della materia della cattedra nella classe, chiunque le abbia firmate
(supplenze e compresenze incluse), come le ore di assenza per disciplina della pagella.
Scelta della scuola (`schools.subject_absence_*`, `/segreteria/parametri`): da quanti minuti un'ora
persa in parte conta intera (all'inizio mai: si contano i minuti) e se sotto la soglia i minuti
contano; se la pagella mostra le ore per materia (all'inizio sì). La validità dell'anno resta sui
minuti (DPR 122/2009), qualunque sia la scelta. Le famiglie non leggono ancora il conteggio per
materia. Pagella: periodo dello scrutinio intermedio, tutto l'anno fino alla fine del periodo per
lo scrutinio finale.
```

## Riga per `docs/devlog.md`

```markdown
- 2026-11-08 REG-9 «Nelle mie ore»: `subjectAbsences` nel dominio (14 test), `GET students/:id/subject-absences` e `GET classes/:id/subject-absences`, scelta della scuola `POST school/subject-absence-settings` (3 colonne di `schools`, migrazione da generare: `INTEGRATION-NOTES.md`), blocco in cima alla scheda dello studente con elenco stampabile e tabella per materia, ore perse sul nome nell'appello e nei voti, ore per materia nella pagella (web e PDF). Aperto: famiglie, tabellone dello scrutinio.
```

## Per `docs/gaps.md`

- Chiudere REG-9.
- Restano aperti (possibili schede nuove):
  - le famiglie e lo studente vedono le ore perse per materia (oggi 403 `staff_only`);
  - il tabellone e la proposta di voto dello scrutinio mostrano le ore per materia accanto al voto
    (oggi solo la pagella le usa);
  - il conteggio a scuola intera (statistiche) per materia.

## Da verificare

- **Soglia dell'ora persa in parte**: se un'entrata a metà ora diventi un'ora persa e da quanti minuti
  lo decide il regolamento della scuola o il collegio dei docenti; il valore iniziale conta i minuti.
- **Ore per materia in pagella**: il modello ministeriale del documento di valutazione delle
  superiori non le impone; molte pagelle in uso le riportano. Valore iniziale: sì. Per lo scrutinio
  finale si contano le ore di tutto l'anno: se una scuola volesse solo il secondo periodo, serve una
  scelta in più.
- **Sospensione dalle lezioni**: un giorno di allontanamento non è un'assenza da giustificare; se non
  c'è un'assenza registrata, oggi non conta come ora persa nella materia. Da verificare se le scuole
  la vogliono contare.
- **Assenza oraria lunga**: un'assenza oraria conta solo nell'ora indicata (`slot`), anche se i minuti
  ne coprono più d'una; come nell'appello (`presenceAt`).
- **Entrata o uscita senza orario né ora**: non costa minuti nella materia (numero incerto), mentre
  per la validità dell'anno contano i minuti scritti.
- **Lezioni «firmate»**: si contano le lezioni registrate e non annullate, anche quelle firmate su
  carta (HYB-11) senza firma digitale.
