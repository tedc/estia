# ORD-3 — Le regole di ogni ordine: profilo per ordine con i valori di legge

- Priorità: P0
- Area: Parametri della scuola › Ordini di scuola
- Livello: difficile
- Chi: —
- File: i gruppi di `apps/api/src/school-settings/criteria.ts` (`SCRUTINY`, `HOURS`, `GRADE_SCALE`,
  `TEXTBOOK_CAPS`, `TRIPS`), i parametri di oggi in `packages/db/src/schema/schools.ts` (`passMark`,
  `maxDebtSubjects`, `studentsPerCompanion`, `textbookCapsCents`)
- Esempio: un gruppo di `apps/api/src/school-settings/criteria.ts` (per esempio `SCRUTINY`) con il suo
  valore iniziale e la sua lettura
- Controllo: test di dominio sui valori iniziali di ogni ordine, test RLS in `packages/db/src/rls.test.ts`,
  e2e dell'API, poi `pnpm check`

Deciso dall'umano il 20/11: un registro solo, gli ordini sono dati, le regole sono per ordine con i
valori della legge e la scuola cambia ciò che la legge lascia a lei. Oggi i parametri sono per scuola: un
comprensivo ha bisogno di valori diversi per la primaria e per la media.

Fatto quando:

1. Nel dominio c'è un **tipo di regole per ordine** con i valori iniziali di ciascun ordine: anni di
   corso e anno finale, forma della valutazione (nessuna, giudizi, decimi) con la scala, forma del
   comportamento, esito dell'ultimo anno, credito sì o no, sospensione del giudizio sì o no, quota di
   frequenza per la validità (nessuna dove non c'è), ore obbligatorie, anni della certificazione delle
   competenze, studenti per accompagnatore.
2. Ogni valore iniziale **cita la norma** nel commento, o dice «da verificare» e rimanda a ORD-30.
3. Una **tabella per scuola e per ordine** salva solo ciò che la scuola cambia, con `school_id`, RLS e
   test. I valori di `schools` restano il predefinito della scuola: niente si rompe per chi c'è già.
4. **Una funzione sola** risponde «le regole di questa classe» unendo legge, scuola e ordine: le schede
   seguenti la usano invece di `level === 5`.
5. **L'API** legge e cambia i valori per ordine (endpoint dei parametri della scuola), con i codici di
   errore stabili; ogni cambio finisce in `audit_log`.

La schermata dei parametri per ordine è una scheda a parte: ORD-33.

## Stato (20/11/2026)

Fatta sul ramo lane/ord:

- dominio: `packages/domain/src/school-level-rules.ts` (`LEGAL_SCHOOL_LEVEL_RULES`, la norma di ogni
  valore in `schoolLevelRuleSources` con `toVerify` per ciò che aspetta ORD-30, `schoolLevelRules`
  che unisce legge, scuola e ordine, `checkSchoolLevelOverrides`, `isFinalYear`);
- tabella `school_level_rules` (`slr_…`, migrazioni `0320` e `0321`), test RLS in
  `packages/db/src/rls.test.ts`;
- API: `apps/api/src/level-rules/` con `classRulesOf()` (la funzione sola delle schede seguenti),
  `GET school/level-rules`, `GET`/`POST school/level-rules/:schoolLevel`, `GET classes/:id/rules`.

Resta alle schede seguenti: usare `classRulesOf()` al posto di `level === 5` (ORD-5 … ORD-10), i
tetti dei libri per ordine (ORD-26), la schermata (ORD-33), la verifica dei valori «da verificare»
(ORD-30).
