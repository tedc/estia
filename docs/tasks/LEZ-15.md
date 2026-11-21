# LEZ-15 — «Lezioni»: leggere le bozze di arthistory

- Priorità: P2
- Area: Strumenti separati › Lezioni (pacchetto L0 e app)
- Modo: entrambi
- Livello: media
- Chi: —
- File: un file nuovo src/from-arthistory.ts in packages/lesson-deck con i test e alcune bozze inventate come
  esempi; un documento nuovo docs/formats/arthistory-draft.md; il caricamento dell'archivio (LEZ-6) e il file da
  solo (LEZ-17)
- Esempio: il riassunto del formato e le corrispondenze nel piano `docs/plans/2026-11-21-lezioni.md` §11 (il
  progetto arthistory non serve: sta fuori da questo repository)
- Controllo: test con bozze inventate (ogni campo passa al suo posto; `immagineQuery` non passa e lo dice;
  `immagineLocale` propone la base art. 70-bis senza deciderla), `pnpm check`

Il docente di arthistory ha 95 bozze. Dipende da LEZ-1 e LEZ-6. Dentro il registro è un caricamento una volta
sola nell'archivio; da solo, un'apertura di file.

Fatto quando:

1. docs/formats/arthistory-draft.md scrive il formato del piano §11 come specifica, con due o tre bozze inventate
   (testo inventato, nessuna immagine vera).
2. `fromArthistoryDraft(json)` restituisce una presentazione con preset `storia-arte`, scheda «Opera» e id di
   slide stabili, più un riassunto: che cosa è passato, che cosa no, i controlli.
3. Le immagini locali restano senza base finché il docente non la conferma (LEZ-25); `immagineUrl` diventa
   `pickedBy: 'teacher'`; `uscita` e `laboratorio` diventano `lesson` con un avviso.
4. Prima di salvare, il docente vede il riassunto per file e conferma.
