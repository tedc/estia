# PLAN-5: integration notes

Branch card/plan-5. Schema changed only in the Drizzle TS (`packages/db/src/schema/bodies.ts`,
`student-plans.ts`, `schools.ts`); no file in `packages/db/drizzle/`. Generate the migration with
`pnpm --filter @registro/db db:generate` (next numbers after `0193`), check it matches the SQL
below, then add the hand-written grants file.

## 1. Schema (generated, e.g. `0194_plan_adult_signature.sql`)

Expected content, all additive:

```sql
ALTER TABLE "body_members" ADD COLUMN "qualification" text;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD COLUMN "qualification" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "adult_plan_signers" text DEFAULT 'student_and_guardians' NOT NULL;--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD COLUMN "role" text DEFAULT 'guardian' NOT NULL;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_qualification_check" CHECK ("body_members"."qualification" is null or btrim("body_members"."qualification") <> '');--> statement-breakpoint
ALTER TABLE "student_plan_signatures" ADD CONSTRAINT "student_plan_signatures_role_check" CHECK ("student_plan_signatures"."role" in ('guardian', 'self'));
```

No new table, so no `registro_enable_tenant_rls` call: the three tables already have RLS
(`0062_bodies_rls.sql`, `0075_plan_cycle_rls.sql`, `schools`).

## 2. Grants and backfill (hand-written, e.g. `0195_plan_adult_signature_grants.sql`)

`body_members`, `meeting_attendance` and `student_plan_signatures` have table-level
`GRANT SELECT, INSERT` to `registro_app`, which covers the new columns. `role` must stay
not updatable (a signature is never changed): no column grant. Only the school's choice is
written by the app:

```sql
-- PLAN-5: the presidenza chooses who signs the plans of a student of age.
GRANT UPDATE (adult_plan_signers) ON schools TO registro_app;--> statement-breakpoint
-- Signatures already taken by the student for their own PFI were recorded before `role` existed.
UPDATE student_plan_signatures sig SET role = 'self'
FROM student_plans p JOIN students st ON st.school_id = p.school_id AND st.id = p.student_id
WHERE p.school_id = sig.school_id AND p.id = sig.plan_id AND st.user_id = sig.user_id;
```

The backfill runs as the migration owner (RLS does not apply to the owner). If the integrator
prefers no data change in a migration, skip it: those rows then read `guardian`, which is wrong
only for the PFI signed by the student before PLAN-5 (probably none in production).

## 3. Tests to run with the database

- `packages/db/src/plan-5.test.ts` (new): `role` default and check, not updatable, qualification
  check, `adult_plan_signers` writable, another school out.
- `apps/api/src/student-plans/plan-5.e2e.test.ts` (skip removed), plus the permission-denied
  tests in `plan-cycle.e2e.test.ts` and `special-data.e2e.test.ts`.
- `apps/api/src/school-settings/criteria.e2e.test.ts` (new group `plan-signature-settings`).
- `apps/web/e2e/admin.e2e.ts` › «parametri: la presidenza sceglie chi firma i piani degli
  studenti maggiorenni (PLAN-5)».

## 4. docs/decisions.md entry

```md
## 2026-11-08 — Firma del piano dello studente maggiorenne e presenti del GLO (PLAN-5)

Lo studente maggiorenne legge e firma da sé ogni suo piano (PEI, PDP, PFI): la firma ha
`role: 'self'` in `student_plan_signatures`, quella dei genitori `role: 'guardian'`. Se firmano
anche i genitori di un maggiorenne lo decide la scuola (`schools.adult_plan_signers`:
`student` oppure `student_and_guardians`, all'inizio il secondo, che conserva quello che il
registro faceva prima); firmano comunque solo i genitori che vedono ancora il registro del figlio
(scelta dello studente, FAM-1, e regola della scuola). La regola è nel dominio
(`planSignerRole`), la scelta in `/school/plan-signature-settings`.

I presenti all'approvazione di un PEI non si copiano: sono i presenti registrati nella riunione
che l'ha approvato (`meeting_attendance`, bloccata con il verbale approvato), compresi i
componenti senza account. Questi hanno nome e `qualification` («Specialista ASL») in
`body_members`, ripresa nelle presenze alla convocazione: non serviva una tabella nuova, perché
`body_members.user_id` era già facoltativo.

**Da verificare**: chi firma il PEI di uno studente maggiorenne (D.I. 182/2020, art. 3 e
modello di PEI; c.c., art. 2): senza amministratore di sostegno o tutore, la capacità è dello
studente e i genitori non hanno più la responsabilità genitoriale; con un amministratore di
sostegno o un tutore firma lui (oggi è un `guardian` con relazione `legal_guardian`). Se la
lettura è questa, il valore iniziale giusto sarebbe `student`.
```

## 5. docs/devlog.md line

```md
- 2026-11-08 PLAN-5: lo studente maggiorenne legge e firma ogni suo piano (`role: 'self'`), i
  genitori di un maggiorenne firmano se la scuola lo prevede (`/school/plan-signature-settings`,
  blocco in Parametri); `approval.presentMembers` dalle presenze della riunione, componenti senza
  account con `qualification`. Dominio 22 test sui piani, e2e PLAN-5 senza skip, test db nuovo.
  Migrazione da generare (INTEGRATION-NOTES.md). Aperto: schermata per aggiungere componenti a un
  organo, studente maggiorenne componente di diritto del GLO.
```

## 6. docs/gaps.md

PLAN-5 is done: remove its line (or mark it done) in the «Delibere» section.

## 7. Left open

- **No web screen adds members to a body** (`POST bodies/:id/members` has no form in
  `/organi`): the ASL specialist is added only through the API today. The seduta page shows the
  qualification and «senza account». Worth a small card (`facile`).
- **The student as member of their own GLO**: D.I. 182/2020, art. 3, c. 8 asks for the active
  participation of the student in the secondary school. `membersOf` adds teachers and guardians
  by right, not the student. Da verificare whether the adult student (or every student of the
  secondaria di II grado) should be a member by right; if schools differ, a setting.
- **Adult student without account**: they cannot sign in the register; the school can still
  record their paper signature only by attaching the signed PDF (no «signed on paper» mark for
  plans, unlike SUB-7).
- `presentMembers` reads the attendance live: until the minutes are approved the attendance may
  still change, and the approval shows the change. Freezing it at approval time would need a
  table; not done.
