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
