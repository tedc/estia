# ORD-2 — Gli ordini di scuola come dati: classi, plessi e contratti

- Priorità: P0
- Area: Struttura › Ordini di scuola
- Livello: difficile
- Chi: —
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
