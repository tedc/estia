# Integration notes — REG-6 (branch «card/reg-6»)

Not committed to `packages/db/drizzle/`: the integrator generates the migration (one at a time)
from the Drizzle schema, reviews it against the SQL below, then removes this file.

## Migration needed

Schema changes (TS only): `packages/db/src/schema/schools.ts` (`countedAssessmentKinds`) and
`packages/db/src/schema/agenda.ts` (`studyGroupId` + `assessments_study_group_fk`).

Expected SQL (e.g. `0143_assessment_kinds_groups.sql`, from `drizzle-kit generate`):

```sql
ALTER TABLE "schools" ADD COLUMN "counted_assessment_kinds" "assessment_kind"[] DEFAULT '{written,oral,practical,graphic}' NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" ADD COLUMN "study_group_id" text;--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_study_group_fk" FOREIGN KEY ("school_id","study_group_id") REFERENCES "public"."study_groups"("school_id","id") ON DELETE no action ON UPDATE no action;
```

Grants (hand-written, e.g. `0144_assessment_kinds_groups_grants.sql`; no new table, so no
`registro_enable_tenant_rls`; `assessments` keeps its RLS and its INSERT/SELECT grants, which
cover the new column; `study_group_id` must NOT get `GRANT UPDATE`: an act is not rewritten):

```sql
-- REG-6: the kinds of assessment that count in the limits are a choice of the school,
-- changed by the presidenza (POST /school/assessment-settings, audited).
GRANT UPDATE (counted_assessment_kinds) ON schools TO registro_app;
```

Then run in dev with a test database: `packages/db/src/assessment-groups.test.ts`,
`apps/api/src/agenda/reg-6.e2e.test.ts` (skip removed), `apps/api/src/agenda/agenda.e2e.test.ts`,
`apps/api/src/school-settings/criteria.e2e.test.ts` (new `assessment-settings` group),
`apps/api/src/school-settings/school-settings.e2e.test.ts`.

## docs/decisions.md entry

```md
### 2026-11-08 — Verifiche: i tipi che contano li sceglie la scuola, le verifiche di gruppo contano per studente (REG-6)

Quali tipi di verifica contano nei limiti al giorno e alla settimana è una scelta della scuola
(`schools.counted_assessment_kinds`, `GET`/`POST /school/assessment-settings`, presidenza, in
«Parametri della scuola»); il valore iniziale è «tutti i tipi», cioè il comportamento di prima.
Una verifica di un altro tipo si programma sempre. Si sceglie l'elenco dei tipi che contano, non
di quelli esclusi: almeno uno, perché i limiti li fissa la delibera del collegio
(`POST /school/assessment-limits`) e non si devono poter spegnere da qui. I limiti restano con la
delibera: `assessment-settings` accetta solo `countedKinds` (campi in più si ignorano).
Una verifica può essere di un gruppo (`assessments.study_group_id`, `POST /assessments` con
`studyGroupId`): `checkAssessmentLoad` conta per studente, le verifiche di classe pesano su tutti,
quelle di gruppo solo sui membri del gruppo iscritti alla classe quel giorno; il conteggio
riportato è quello dello studente più carico. Il gruppo deve avere studenti della classe
(`study_group_not_in_class`, 422). Il gruppo di una verifica non si cambia: si annulla e si rifà.
```

## docs/devlog.md line

```md
- 2026-11-08 — feat: REG-6 tipi di verifica che contano (`schools.counted_assessment_kinds`, `GET`/`POST /school/assessment-settings`, blocco in `/segreteria/parametri`) e verifiche di gruppo (`assessments.study_group_id`, «Per chi» nell'agenda della classe per chi insegna a un gruppo); `checkAssessmentLoad` conta per studente. Test: 6 di dominio, 2 db (saltati senza database), e2e `reg-6` senza skip e `assessment-settings` in `criteria.e2e`. Migrazione da generare (0143 + grant).
```

## docs/gaps.md

Mark REG-6 done (card already says «Fatto il 8/11»).

## Left open

- The family/student agenda shows every assessment of the class, including group ones of other
  groups (now with `studyGroupId` in the answer, `null` = whole class). Filtering a family's agenda
  to its child's groups is a possible follow-up card.
- The teacher's week view (`AgendaWeek`) does not mark group assessments yet; the teacher's own
  list in the class agenda does («solo <gruppo>»).
- No web e2e added for the new block; `apps/web/e2e/admin.e2e.ts` could tick a kind in
  «Verifiche che contano nei limiti».
