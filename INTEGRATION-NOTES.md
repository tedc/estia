# Integration notes — SCR-2 (giudizi di religione e dell'attività alternativa)

Branch card/scr-2. Nessuna migrazione generata (vincolo del compito): lo schema Drizzle è
aggiornato in `packages/db/src/schema/schools.ts` e `packages/db/src/schema/scrutiny.ts`.
Generare con `pnpm --filter @registro/db db:generate` e confrontare con l'SQL qui sotto.

## SQL

Migrazione dello schema (per esempio `0167_religion_judgements.sql`, il numero dopo l'ultima unita):

```sql
ALTER TABLE "schools" ADD COLUMN "religion_judgement_scale" text[];--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD COLUMN "religion_kind" text;--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD COLUMN "religion_judgement" text;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_religion_judgement_scale_check" CHECK ("schools"."religion_judgement_scale" is null or cardinality("schools"."religion_judgement_scale") between 2 and 12);--> statement-breakpoint
ALTER TABLE "scrutiny_students" ADD CONSTRAINT "scrutiny_students_religion_check" CHECK (("scrutiny_students"."religion_kind" is null and "scrutiny_students"."religion_judgement" is null) or ("scrutiny_students"."religion_kind" in ('catholic_religion', 'alternative_activity') and btrim("scrutiny_students"."religion_judgement") <> ''));
```

Grant (per esempio `0168_religion_judgements_rls.sql`). Nessuna tabella nuova, quindi nessuna
`registro_enable_tenant_rls`: le due tabelle hanno già la RLS (0018 e lo schema iniziale).
`guard_scrutiny_open` di 0018 (BEFORE INSERT OR UPDATE su `scrutiny_students`) congela già le colonne
nuove a scrutinio chiuso.

```sql
-- SCR-2: the judgement of religion or of the alternative activity, written while the scrutinio is
-- open (guard_scrutiny_open of 0018 freezes it), every change in audit_log.
GRANT UPDATE (religion_kind, religion_judgement) ON scrutiny_students TO registro_app;--> statement-breakpoint
-- The school's scale of the judgements (POST /school/religion-judgement-settings, presidenza);
-- null = the register's suggestion.
GRANT UPDATE (religion_judgement_scale) ON schools TO registro_app;
```

`SELECT` e `INSERT` su `scrutiny_students` e `SELECT` su `schools` ci sono già.

Test da far girare con il database di test: `packages/db/src/religion-judgements.test.ts`,
`apps/api/src/scrutiny/scr-2.e2e.test.ts` (tolto lo skip, ora `skipIf(!HAS_TEST_DATABASE)`), poi
`apps/api/src/scrutiny/scrutiny.e2e.test.ts` e `apps/api/src/presence/arrangements.e2e.test.ts`
(permessi negati, devono restare verdi); web: `apps/web/e2e/admin.e2e.ts` › «parametri: la
presidenza sceglie la scala dei giudizi di religione».

## Modifiche alla specifica `scr-2.e2e.test.ts`

- Il coordinatore ora ha una cattedra nella classe: `isClassCoordinator` lo richiede, senza di essa
  `POST /scrutinies` risponde `council_chair_required` (come in `conf-10.e2e.test.ts`).
- In più: l'attività alternativa non compare fra le materie a voto; un caso sulla scala della
  scuola (lettura con `defaults`, `role_required` per il docente, `duplicate_judgement`, giudizio
  fuori scala `judgement_not_in_scale`, scrittura normalizzata «Moltissimo» → `moltissimo`).

## Voce per `docs/decisions.md` (2026-11-08)

```md
### 2026-11-08 — Giudizi di religione e dell'attività alternativa (SCR-2)

Religione cattolica e attività alternativa hanno un giudizio, non un voto (DPR 122/2009, art. 2,
c. 4-5, e art. 4, c. 1): due colonne di `scrutiny_students` (`religion_kind`, `religion_judgement`),
congelate con lo scrutinio, fuori da `scrutiny_grades` e dalla media. Lo scrive il docente di
religione della classe per chi si avvale dell'IRC, il docente della cattedra sul gruppo
`religion_alternative` per i membri del gruppo, oppure la presidenza; per studio assistito, studio
individuale e uscita nessun giudizio (`religion_judgement_not_applicable`). Le cattedre sui gruppi
`religion_alternative` non entrano più fra le materie a voto dello scrutinio. Il tipo è la scelta
dell'anno al momento della scrittura: se la scelta cambia a scrutinio aperto, il giudizio dell'altro
tipo non si mostra più e va riscritto.
La scala è un parametro della scuola (`schools.religion_judgement_scale`, `GET/POST
school/religion-judgement-settings`, vuoto = proposta del registro «insufficiente, sufficiente,
discreto, buono, distinto, ottimo»). I giudizi già scritti restano con le loro parole.
**Da verificare**: la scala di legge e quella in uso (DPR 122/2009, art. 2; C.M. sulla nota
separata), con il collegio docenti; e se basta mostrare nel tabellone ai docenti della classe chi si
avvale dell'IRC (dato di categoria particolare, GDPR art. 9) o se va limitato.
```

## Riga per `docs/devlog.md`

```md
- 2026-11-08 — SCR-2: giudizi di religione e attività alternativa nello scrutinio
  (`POST scrutinies/:id/religion-judgements`, `religion` per studente, fuori dalla media), scala per
  scuola (`GET/POST school/religion-judgement-settings`, blocco in Parametri, colonna nel tabellone); dominio
  `religionJudgementKind`, `judgementInScale`, `checkJudgementScale` (3 test); migrazione da generare
  (INTEGRATION-NOTES.md). Aperti: giudizio nella pagella e nel PDF, obbligo del giudizio alla chiusura.
```

## Da verificare

- La scala dei giudizi (DPR 122/2009, art. 2; nota separata per l'IRC): la proposta del registro è
  «insufficiente, sufficiente, discreto, buono, distinto, ottimo»; ogni scuola la cambia.
- Privacy (GDPR art. 9): `GET scrutinies/:id` ora dice ai docenti della classe chi si avvale dell'IRC
  o dell'attività alternativa (`religion.kind`). Serve allo scrutinio; da confermare con il DPO.

## Lasciato aperto

- La pagella (`apps/api/src/scrutiny/report-card-pdf.ts`, `GET students/:id/report-cards`) non mostra
  ancora il giudizio di religione (nota separata): scheda da aprire.
- La chiusura dello scrutinio non richiede il giudizio di religione: se la scuola lo vuole
  obbligatorio, un parametro in più.
- Nessuna scheda in `docs/gaps.md` aggiornata (lo fa l'integratore): SCR-2 è chiusa.
