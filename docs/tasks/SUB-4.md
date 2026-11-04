# SUB-4 — Supplenze per plesso e disponibilità con il tipo

- Priorità: P2
- Area: Personale › Supplenze dell'ultimo minuto
- Livello: difficile (migrazione)
- Chi: —
- File: `dashboard` in `apps/api/src/cover/cover.service.ts`, `staff_availability` in `packages/db/src/schema/staff.ts`, `coverReasons` in `packages/domain/src/cover.ts`
- Esempio: `campusChange` e i motivi `reasons` già in `packages/domain/src/cover.ts`
- Controllo: `pnpm --filter @registro/domain test`, i test di `cover`, poi `pnpm check`
- Fatto quando: il cruscotto si filtra per plesso (la referente di un plesso vede il suo) e gli
  elenchi da cui si scelgono assenti e supplenti mostrano solo i docenti di quel plesso (chi ci ha
  almeno una classe, o nessuna: come `docentiDelPlesso` di `teachers-table`); chi
  insegna su più plessi senza lezioni accanto all'ora ha il motivo «verifica la sede»; l'ora a
  disposizione ha un tipo (potenziamento, a disposizione, progetto come il bar didattico) che compare
  nei motivi e, se la scuola lo decide, nell'ordine

Da non copiare da `teachers-table`: il plesso ricavato dalla lettera della sezione (qui c'è `campusId`)
e lo spostamento dei docenti in compresenza altrove, spesso di sostegno: resta escluso, salvo una
scelta esplicita della scuola (da verificare con un DS).

Dal 30/10 e dal 3/11, ancora da `teachers-table`:
- l'ora «D» del docente di sostegno è a disposizione e va prima del potenziamento (tipo di
  disponibilità `support_disposal`, ordine da confermare con un DS);
- gli **anticipi** (regola del 3/11, sostituisce quella del 30/10): l'anticipo serve solo a far
  uscire prima la classe. Lo fa chi ha l'**ultima ora di lezione** della classe quel giorno ed è
  libero adesso (cella vuota, potenziamento, disposizione): fa ora quell'ora e la classe esce un'ora
  prima; dopo un anticipo l'ultima ora cambia e il cruscotto propone chi ha la nuova. Nel cruscotto
  vanno in un gruppo a parte sotto i disponibili e non contano per «contesa» e «nessuno disponibile»;
- **entrata posticipata** (se è la prima ora della classe, o le ore prima sono già posticipate) e
  **uscita anticipata** (se è l'ultima ora): l'ora si risolve senza supplente. Da noi sono uscite e
  entrate della classe (permessi della classe, avviso alle famiglie da decidere con un DS); chi era
  in compresenza in quell'ora diventa libero, chi ha anticipato non si propone nell'ora lasciata;
- nel **foglio firme** (SUB-2) la colonna del sostituto dice anche «anticipo», «entrata posticipata»,
  «uscita anticipata», e sotto c'è l'elenco delle classi che entrano dopo o escono prima con l'ora,
  per la portineria.
