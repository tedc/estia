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
