# ORD-2 — Gli ordini di scuola come dati: classi, plessi e contratti

- Priorità: P0
- Area: Struttura › Ordini di scuola
- Livello: difficile
- Chi: Claude
- File: `packages/domain/src/vocabulary.ts` (vocabolario nuovo degli ordini), `class_groups` e `campuses`
  in `packages/db/src/schema/structure.ts`, `packages/contracts/src/structure.ts` (oggi `level` 1–5 senza
  ordine), `apps/api/src/structure/structure.service.ts`, le classi in segreteria
  `apps/web/src/app/(app)/segreteria/classi/`
- Esempio: un enumerato aggiunto in coda in `packages/domain/src/vocabulary.ts` e una colonna facoltativa
  con valore iniziale per i dati che ci sono
- Controllo: migrazione rivista, test in `packages/db/src/rls.test.ts` se tocca tabelle, e2e dell'API
  (due classi «1 A» di ordini diversi nello stesso anno), poi `pnpm check`

Deciso dall'umano il 20/11: il registro copre ogni ordine di scuola. Questa scheda è la fondazione: dopo
di lei ogni regola può chiedere «di che ordine è questa classe?». Si fa dopo ORD-1, con le sue scelte.

Fatto quando:

1. Il **vocabolario degli ordini** sta in `packages/domain/src/vocabulary.ts`, con il commento italiano
   di ogni voce. I client tollerano valori sconosciuti.
2. Ogni **classe ha il suo ordine** (colonna nuova, le classi di oggi prendono secondaria di secondo
   grado). L'unicità delle classi comprende l'ordine, come deciso in ORD-1.
3. Il **plesso può dire il suo ordine** (facoltativo): serve ai comprensivi per filtrare e come valore
   iniziale delle classi nuove del plesso.
4. Le **API accettano e restituiscono l'ordine** come campo facoltativo: chi non lo manda ottiene il
   valore del plesso o quello della scuola. Nessun campo rinominato.
5. La **segreteria sceglie l'ordine** creando o modificando una classe, e vede le classi raggruppate per
   ordine. Una scuola con un ordine solo non vede la scelta.

Fatto il 20/11, in attesa dell'integrazione (migrazione da rivedere dall'umano): vocabolario
`SCHOOL_LEVELS` e regole in `packages/domain/src/school-levels.ts` (anni di corso per ordine, ordine
iniziale di una classe, nome «Sezione A» per l'infanzia); colonne `school_level` su `class_groups` (le
classi di oggi: secondaria di secondo grado) e su `campuses`; unicità con l'ordine e controllo degli anni
per ordine; `schoolLevel` nei contratti di classi e plessi, `POST classes/:id/school-level` e
`POST campuses/:id/school-level`; in segreteria la scelta dell'ordine e le classi per ordine quando la
scuola ne ha più d'uno. Test: dominio, `packages/db/src/core-model.test.ts`,
`apps/api/src/structure/school-levels.e2e.test.ts`. Restano ad altre schede: il passaggio d'anno, che per
ora rifiuta gli ordini diversi dalle superiori (ORD-7), nomi e import per ordine (ORD-4), libri per
ordine (ORD-26), età dei bambini dell'infanzia sullo studente (ORD-20).
