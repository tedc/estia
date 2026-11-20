# ORD-28 — I modelli di documento seguono l'ordine della classe

- Priorità: P1
- Area: Documenti della scuola
- Livello: media
- Chi: —
- File: `DOCUMENT_KINDS` in `packages/domain/src/vocabulary.ts` (elenco chiuso: piano di lavoro, programma
  svolto, relazione finale, documento del 15 maggio), `packages/domain/src/documents.ts`,
  `apps/api/src/documents/documents.service.ts` (il 15 maggio legato a `level !== 5`), la pagina
  `apps/web/src/app/(app)/documenti/page.tsx`; le schede DOC-1, DOC-10, DOC-11 e DOC-18 in `docs/tasks/`
- Esempio: il ciclo bozza → inviato → approvato in `packages/domain/src/documents.ts`
- Controllo: test di dominio, e2e dell'API e della webapp con una scuola di due ordini e `expectAccessible`,
  poi `pnpm check`

Deciso dall'umano il 20/11, due volte: ogni ordine di scuola, e ogni documento che oggi si compila a mano
fuori dal registro va fatto nel registro e mandato da lì alla segreteria didattica. I modelli di documento
della scuola sono le schede DOC: il modello sa già a quali ordini vale (DOC-1) e i modelli iniziali sono
diversi per ordine (DOC-18). Questa scheda li **collega agli ordini delle classi** di ORD-2. Si fa dopo
DOC-1 e ORD-2.

Fatto quando:

1. **Un vocabolario solo**: gli ordini dei modelli di documento sono quelli di ORD-2, non un secondo
   elenco.
2. **Il docente vede i modelli del suo ordine**: per una cattedra di primaria la programmazione di team
   (DOC-11), per una 5ª superiore il documento del 15 maggio (DOC-10); in un comprensivo chi insegna in
   due ordini vede i modelli di entrambi, ognuno per le sue classi.
3. **Il documento del 15 maggio** dipende dal modello e dall'ordine (ultimo anno delle superiori), non
   più da `level !== 5` nel servizio.
4. **Le scadenze** delle consegne (DOC-4) si possono dare per ordine.
5. Una scuola con un ordine solo vede solo i suoi modelli.
