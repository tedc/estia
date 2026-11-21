# Integration notes: lane/ord (ORD-3)

For the integrator: text to move into the shared files, then delete this file.

## Migrations

- `packages/db/drizzle/0320_ord_3_school_level_rules.sql`: new table `school_level_rules`
  (additive only: `CREATE TABLE`, two foreign keys).
- `packages/db/drizzle/0321_ord_3_school_level_rules_rls.sql`: RLS, `SELECT, INSERT` and
  `UPDATE` of the value columns only to `registro_app`, no `DELETE`.

Snapshots `packages/db/drizzle/meta/0320_snapshot.json` and `packages/db/drizzle/meta/0321_snapshot.json`; `_journal.json` entries with
`idx` 320 and 321. Renumber after the last migration of main (the snapshot chain goes through the
`prevId` of 0320, which is the id of `0289_snapshot.json`).

## Shared files touched (small, additive)

- `apps/api/src/app.module.ts`: `LevelRulesController`, `LevelRulesService`.
- `packages/db/src/schema/index.ts`: `export * from './school-level-rules'`.
- `packages/domain/src/ids.ts`, `packages/contracts/src/common.ts`: prefix `schoolLevelRules: 'slr'`.
- `packages/domain/src/vocabulary.ts`: `EVALUATION_FORMS`, `BEHAVIOUR_FORMS`, `LEVEL_CLOSURES` at the end
  (`FINAL_OUTCOMES` was taken by the scrutinio).
- `packages/client/src/paths.ts`: regenerated (`pnpm --filter @registro/client generate`).
- `apps/api/src/school-settings/criteria.ts`: **not touched** (the SESSION group of the security lane
  merges cleanly).

## docs/decisions.md

```md
### 20/11/2026: le regole di ogni ordine sono un profilo per ordine con la norma accanto (ORD-3)

**Decisione.** `packages/domain/src/school-level-rules.ts` tiene un profilo per ognuno dei sette
ordini (`LEGAL_SCHOOL_LEVEL_RULES`): anni e anno finale, valutazione (nessuna, giudizi, decimi) con
la scala, comportamento, esito dell'ultimo anno, anni del credito, sospensione del giudizio, quota di
frequenza, ore di educazione civica e di orientamento, anni della certificazione delle competenze,
studenti per accompagnatore. Ogni valore ha la sua norma (`schoolLevelRuleSources`) e `toVerify`
dove viene da fonti secondarie (ORD-30). La scuola cambia solo sette valori
(`SCHOOL_LEVEL_CHANGEABLE`: scale dei giudizi e del comportamento, sufficienza, debiti, ore,
accompagnatori), e solo dove l'ordine li ha, mai sotto il minimo di legge delle ore. Le regole di
una classe si leggono in tre strati: legge, poi i valori di oggi della riga `schools` (restano il
predefinito della scuola, solo dove l'ordine ha quel valore), poi la riga di `school_level_rules`
di quell'ordine. Nell'API la funzione sola è `classRulesOf()` (`apps/api/src/level-rules/level-rules.ts`).

**Perché.** Un comprensivo ha bisogno di valori diversi per la primaria e per la media senza rompere
le scuole che ci sono già: con i valori di `schools` come strato di mezzo una superiore che non
cambia nulla legge esattamente le regole di oggi. La tabella è un parametro, non un atto: una riga
per scuola e ordine riscritta dalla presidenza, ogni cambio in `audit_log`, nessuna cancellazione
(le colonne vuote tornano al predefinito). Una tabella a parte invece di colonne nuove in `schools`
perché i valori sono per ordine; i gruppi di `criteria.ts` restano come sono.

**Da verificare (ORD-30).** Tutti i valori di CPIA e adulti (anni, valutazione, nessun voto di
comportamento, quota del 70% dalle Linee guida del DI 12/3/2015, credito degli adulti, ore di
educazione civica, certificazione nel primo livello); gli accompagnatori dell'infanzia (CM 291/1992,
più bassi per i piccoli); la scala «Livello raggiunto / non raggiunto» dell'alfabetizzazione; il
massimo di 3 materie con debito delle superiori (l'OM 92/2007 lo lascia al collegio: è la scelta
consueta e il predefinito di `schools`, non un numero di legge).
```

## docs/devlog.md

```md
- ORD-3 (lane/ord): regole per ordine nel dominio (`school-level-rules.ts`, sette ordini con la norma
  di ogni valore, «da verificare» per CPIA e adulti), tabella `school_level_rules` (`slr_`, migrazioni
  0320–0321, RLS), API `GET school/level-rules/:schoolLevel` e `GET classes/:id/rules` con `classRulesOf()`; test: dominio
  +17, RLS +2, e2e API +7, vocabolario +4. Restano: usare `classRulesOf()` al posto di `level === 5`
  (ORD-5 … ORD-10), tetti dei libri per ordine (ORD-26), schermata (ORD-33), verifica (ORD-30).
```

## docs/gaps.md

Close ORD-3 (20/11/2026). Nothing new: what remains is already in ORD-5 … ORD-10, ORD-26, ORD-30,
ORD-33.

## Review (21/11/2026, adversarial reviewer)

Checked against «Fatto quando» of `docs/tasks/ORD-3.md`: points 1 to 5 are really done (domain
profile for the seven levels, a norm or «da verificare» for every value, `school_level_rules` with
`school_id`, RLS and two tests in `packages/db/src/rls.test.ts`, `classRulesOf()` as the one
function, the API with stable codes and `audit_log`). Migrations 0320 and 0321 apply on a fresh
test database (the db suite rebuilds `registro_test_ord`: 301/301). Tenant isolation, role checks
(staff read, presidenza writes), additive migrations and the no-DELETE grants hold.

Fixed:

- `POST school/level-rules/:schoolLevel` silently dropped unknown fields: a body with a value the
  law fixes (`{ "attendanceShare": 0.5 }`) or a misspelt field answered 201 and, because writing
  replaces, put every other change of the level back to the default. The input schema is now
  strict (400 `validation_failed`), the response keeps the plain shape; e2e test added.
- The source of `maxDebtSubjects` of the superiori said «legge» (DPR 122/2009, OM 92/2007), but no
  norm fixes the number: the OM leaves it to the collegio. Now its own source, marked «da
  verificare» for ORD-30; domain test added. The decision text above lists it.

Not changed, for the integrator or later cards:

- «Ore obbligatorie» of the card is read as the hours of Educazione civica and orientation; the
  annual monte ore of each level (the base of the attendance share) is not in the profile, it comes
  from the timetable today. If the human meant that, it is a small follow-up card.
- The school-wide hours of `schools` are minutes and the profile reads whole hours
  (`Math.round(minutes / 60)`); a school-wide value below the law's minimum (for example 0 minutes
  of Educazione civica) still shows as is, only the per-level overrides are checked against it.
- The values marked «da verificare» still wait for ORD-30.

# Integration notes: lane/ord (ORD-8)

## Migrations

- `packages/db/drizzle/0322_ord_8_grade_judgements.sql`: new table `grade_judgements`, three
  nullable columns and a CHECK on `school_level_rules` (additive only).
- `packages/db/drizzle/0323_ord_8_grade_judgements_rls.sql`: RLS on `grade_judgements`, `SELECT,
  INSERT` and `UPDATE` of the cancellation columns only, the `guard_cancellation` trigger; `UPDATE`
  of the three new columns of `school_level_rules`.

Snapshots `packages/db/drizzle/meta/0322_snapshot.json` and `packages/db/drizzle/meta/0323_snapshot.json`; `_journal.json` entries 322 and 323
(the `prevId` of 0322 is the id of 0321). Renumber after main's last migration together with
0320–0321.

## Shared files touched (small, additive)

- `apps/api/src/app.module.ts`: `GradeJudgementsController`, `GradeJudgementsService`.
- `packages/db/src/schema/index.ts`: `export * from './grade-judgements'`.
- `packages/domain/src/ids.ts`, `packages/contracts/src/common.ts`: prefix `gradeJudgement: 'gjd'`.
- `packages/domain/src/vocabulary.ts`: `FAMILY_JUDGEMENT_VISIBILITIES` at the end.
- `apps/api/src/register/register.service.ts`: `recordGrade` refuses marks where tests have
  judgements (`grades_not_for_this_class`).
- `apps/api/src/statistics/statistics.service.ts`: `averages` uses `averageOfMarks`.
- `apps/web/e2e/demo-school.ts`: `signIn` exported for `apps/web/e2e/judgements.e2e.ts`.
- `packages/client/src/paths.ts`: regenerated.
- `apps/api/src/school-settings/criteria.ts`: **not touched**.

## docs/decisions.md

```md
### 21/11/2026: i giudizi delle prove di ogni giorno in una tabella a parte (ORD-8)

**Decisione.** Un giudizio di una prova («Distinto») è una riga di `grade_judgements` (`gjd_`),
non un voto di `grades` con il numero vuoto. Ha il giudizio, il suo posto nella scala (`rank`, 1 il
migliore) e la lunghezza della scala di quel giorno (`scale_size`). Come si valutano le prove lo
dicono le regole dell'ordine (ORD-3): `dailyEvaluation` (giudizi o decimi), `dailyJudgementScale`
(la scala dell'ordine o una lista della scuola; all'inizio i sei giudizi della primaria) e
`familyDailyJudgements` (la famiglia vede tutti i giudizi, quelli che il docente rende visibili,
nessuno). In una classe una sola forma: dove le prove hanno i giudizi `POST grades` risponde
`grades_not_for_this_class`, dove hanno i decimi `POST judgements` risponde
`judgements_not_for_this_class`. Con i giudizi non c'è media (`averageOfMarks` dà `null`): si
mostrano l'ultimo giudizio e se è migliore o peggiore del precedente.

**Perché.** `grades.value` è obbligatorio e lo leggono le medie della statistica, del rischio di
abbandono, dello scrutinio e delle proposte di voto: togliere l'obbligo avrebbe cambiato il tipo di
`value` nell'API pubblica (`number` → `number | null`) e chiesto un controllo in ogni media. Una
tabella a parte lascia tutto com'è e rende impossibile, per costruzione, una media dei giudizi.
Il posto nella scala tiene l'andamento leggibile anche se la scuola cambia la scala più tardi.

**Da verificare (ORD-30).** Che cosa la famiglia deve o può vedere della valutazione in itinere
secondo l'OM 3/2025 (il predefinito è `chosen`, come i voti di oggi).
```

## docs/devlog.md

```md
- ORD-8 (lane/ord): giudizi delle prove di ogni giorno: tabella `grade_judgements` (`gjd_`,
  migrazioni 0322–0323, RLS), tre regole per ordine nuove (forma delle prove, scala, cosa vede la
  famiglia), API `GET classes/:id/judgements`, `POST judgements`, `POST judgements/:id/cancel`,
  `GET students/:id/judgements`, nessuna media con i giudizi; registro con un tasto per giudizio,
  andamento nella scheda dello studente e nell'area della famiglia; test: dominio +8, RLS +4, e2e
  API +7, e2e web +1 con `expectAccessible`. Restano: schermata delle regole (ORD-33), scrutinio
  con i giudizi (ORD-9), verifica sull'OM 3/2025 (ORD-30).
```

## docs/gaps.md

Close ORD-8 (21/11/2026). Nothing new: what remains is in ORD-9, ORD-30, ORD-33.

## Review of ORD-8 (21/11/2026, adversarial reviewer)

Checked against «Fatto quando» of `docs/tasks/ORD-8.md`:

1. Separate table `grade_judgements` (`gjd_`): `school_id`, tenant RLS, `SELECT, INSERT` and
   `UPDATE` of the cancellation columns only, no `DELETE`, the `guard_cancellation` trigger, four
   tests in `packages/db/src/rls.test.ts`. Migrations 0322 and 0323 are additive and apply on a
   fresh test database (the db suite rebuilds `registro_test_ord`). The choice is written for
   `docs/decisions.md` above.
2. Scale per level: primaria six judgements, tenths elsewhere, CPIA alfabetizzazione its two
   levels; the school changes form, scale and family visibility per level (presidenza only, 403
   for a teacher, tested). Not hardcoded: they are values of the level rules.
3. No mean: `averageOfMarks` gives `null`; `GET classes/:id/averages` is null. **Fixed:** the
   student overview (`GET students/:id/overview`, the student page and the family pages) still
   averaged the marks of a class whose level evaluates with judgements (marks given before the
   school switched); now it uses `averageOfMarks` with the class rules. e2e assertion added in
   `apps/api/src/grade-judgements/grade-judgements.e2e.test.ts` (average 7, then null after the
   switch); it fails on the old code.
4. Family visibility `all` / `chosen` / `none`, cancelled never shown: tested end to end, a
   stranger guardian gets 403.
5. One key per judgement in `classi/[id]/voti`, web e2e with `expectAccessible`.
6. Cancel with a reason, once (API 422 and database trigger), audited.

Security: every route has `SchoolContextGuard`; writes check the teaching post with the subject
(`requireClassRegisterAccess`); another school gets 404/403 (tested); inputs are zod schemas.
All grade paths (manual, grade proposals of the tools) go through `recordGrade`, so the
`grades_not_for_this_class` refusal covers them all.

Not changed, for the integrator or later cards:

- The risk of dropout (`statistics.service.ts` risk), the teacher's «today» warnings
  (`today.service.ts`) and the scrutinio (`scrutiny.service.ts`) still average any marks present;
  in a judgement class there are none unless the school switched mid-year. ORD-9 for the
  scrutinio.
- The family home (`famiglia/[sid]/page.tsx`, «Nuovi voti») shows only marks: new judgements do
  not appear there, only in «Andamento». Small follow-up.
- Proposed grades sent by a tool (TOOL-4) for a judgement class are refused when the teacher
  confirms them (422 `grades_not_for_this_class`): tools do not propose judgements yet.
- Pre-existing, not of this card: a substitute of the day may read every subject's grades (and
  now judgements) of the class when no `subjectId` is given (`requireClassRegisterAccess`).
- The highlighted lowest judgement (`rank === scaleSize`) is a display choice of the web.
