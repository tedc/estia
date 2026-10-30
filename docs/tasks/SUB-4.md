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

Dal 30/10, ancora da `teachers-table`:
- l'ora «D» del docente di sostegno è a disposizione e va prima del potenziamento (tipo di
  disponibilità `support_disposal`, ordine da confermare con un DS);
- gli **anticipi**: chi quel giorno è a scuola ma in quell'ora non ha lezione (da noi: motivi
  `extra_hour` + `at_school`), prima chi ha la stessa classe in un'altra ora (`teaches_class`); nel
  cruscotto vanno in un gruppo a parte «Anticipi», sotto i disponibili, e non contano per «contesa»
  e «nessuno disponibile».

