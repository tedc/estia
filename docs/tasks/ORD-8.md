# ORD-8 — Giudizi al posto dei voti nelle prove di tutti i giorni

- Priorità: P0
- Area: Registro › Voti
- Livello: difficile
- Chi: —
- File: `packages/domain/src/grades.ts` (oggi solo voti numerici «secondary-school»), la tabella `grades`
  in `packages/db/src/schema/register.ts` (valore numerico obbligatorio), il gruppo `GRADE_SCALE` di
  `apps/api/src/school-settings/criteria.ts`, il registro in `apps/web/src/components/register/`,
  `apps/web/src/components/student-grades.tsx`
- Esempio: la scala di giudizi di religione `religionJudgementScale` in `packages/db/src/schema/schools.ts`
  e la sua lettura in `packages/domain/src/scrutiny.ts`
- Controllo: test di dominio (nessuna media con i giudizi), test RLS se nasce una tabella, e2e dell'API e
  della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: ogni ordine di scuola. In primaria la valutazione periodica e finale è un
giudizio sintetico (L. 150/2024, OM 3/2025): ottimo, distinto, buono, discreto, sufficiente, non
sufficiente. Molte scuole usano giudizi anche per le prove di ogni giorno. Dopo ORD-3.
Oggi `religionJudgementScale` serve solo a IRC e attività alternativa (`RELIGION_JUDGEMENT_KINDS` in
`packages/domain/src/scrutiny.ts`): è l'esempio di una scala scelta dalla scuola, non una scala dei voti.

Fatto quando:

1. **Un voto può essere un giudizio** di una scala della scuola, in aggiunta al numero: colonna nuova
   facoltativa, oppure una tabella a parte se non si vuole toccare l'obbligo del valore numerico
   (scelta da scrivere in `docs/decisions.md`).
2. **La scala è per ordine** (ORD-3): valore iniziale i sei giudizi di primaria, i decimi per gli
   altri ordini. Le voci sono un parametro della scuola.
3. **Con i giudizi non c'è media**: le funzioni di media restituiscono `null` e le schermate mostrano
   l'andamento dei giudizi, non un numero.
4. **Cosa vede la famiglia** fra un periodo e l'altro lo sceglie la scuola (la valutazione in itinere
   resta ai docenti: da verificare sul testo dell'OM 3/2025, ORD-30): tutti i giudizi, solo alcuni, nessuno.
5. **Inserimento veloce**: il docente sceglie il giudizio con un tasto, come oggi il voto.
6. Un giudizio si annulla con motivo, come il voto.

## Stato (21/11/2026)

Fatta sul ramo lane/ord:

1. **Tabella a parte** `grade_judgements` (`gjd_…`, migrazioni `0311` e `0312`, test RLS in
   `packages/db/src/rls.test.ts`): `grades` tiene il numero obbligatorio, i giudizi non entrano in
   nessuna media.
2. **Scala per ordine**: tre valori nuovi delle regole di ORD-3 (`dailyEvaluation`,
   `dailyJudgementScale`, `familyDailyJudgements` in `packages/domain/src/school-level-rules.ts`,
   colonne in `school_level_rules`): giudizi con i sei della primaria (o la scala che la scuola dà
   all'ordine), decimi negli altri ordini; la presidenza li cambia con
   `POST school/level-rules/:schoolLevel`. Dove le prove hanno i giudizi `POST grades` risponde
   `grades_not_for_this_class`.
3. **Nessuna media**: `averageOfMarks` (`packages/domain/src/judgements.ts`) dà `null` con i
   giudizi, `GET classes/:id/averages` anche; le schermate mostrano l'ultimo giudizio e se è
   migliore o peggiore del precedente (`judgementTrend`).
4. **Cosa vede la famiglia**: `all`, `chosen` (quelli che il docente rende visibili, il predefinito),
   `none`; da verificare sull'OM 3/2025 con ORD-30.
5. **Un tasto per giudizio**: `apps/web/src/components/judgement-book.tsx` in `classi/[id]/voti`
   («1» il migliore), andamento nella scheda dello studente e nell'area della famiglia
   (`apps/web/src/components/student-judgements.tsx`).
6. **Annullamento** con motivo: `POST judgements/:id/cancel`, una volta sola (trigger).

Resta: la schermata per cambiare scala e visibilità è quella delle regole per ordine (ORD-33); lo
scrutinio con i giudizi è ORD-9; la verifica sul testo dell'OM 3/2025 è ORD-30.
