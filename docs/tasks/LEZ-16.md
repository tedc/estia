# LEZ-16 — «Lezioni»: il piano di arthistory, programma e profilo del docente

- Priorità: P2
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: src/from-arthistory.ts in packages/lesson-deck (dopo LEZ-15), con i test; docs/formats/arthistory-draft.md
- Esempio: il piano delle lezioni nel piano `docs/plans/2026-11-21-lezioni.md` §11
- Controllo: test con un piano inventato (ordine, moduli, lezione del primo giorno, lezioni fuori dal programma),
  `pnpm check`

Dipende da LEZ-15.

Fatto quando:

1. `fromArthistoryPlan(json)` restituisce l'elenco del programma (presentazioni in ordine con il testo del modulo
   per anno di corso; `ordine` nullo resta fuori dall'elenco).
2. Restituisce anche un profilo del docente con le sue regole (solo avvisi, LEZ-24): luoghi, pagine obbligatorie,
   lunghezza della narrazione, «incursioni». Il profilo è suo, non della scuola.
3. `recuperoAnno` non crea copie: la stessa presentazione compare nell'elenco di due anni.
