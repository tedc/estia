# TOOL-55 — Importare un PDF o una presentazione nella Didattica e farne una bozza di prova

- Priorità: P2 (dopo DID-1 e TOOL-48)
- Area: Registro › Didattica e Strumenti separati › Verifica
- Modo: dentro il registro
- Livello: difficile
- Chi: —
- File: i materiali di DID-1 (allegati con l'antivirus `apps/api/src/storage/virus-scanner.ts`, i tipi ammessi in
  `packages/domain/src/files.ts`), l'archivio di TOOL-48, il modello `packages/test-paper/src/model.ts` e
  `packages/test-paper/src/parse.ts`, `apps/verifica/src/app/workspace.tsx`, le regole dell'AI
  `docs/rules/privacy-ai.md`
- Esempio: la bozza proposta dall'AI senza nomi di DOC-21 (stesse regole); la bozza del programma svolto (DOC-8),
  proposta e confermata dal docente
- Controllo: test dell'estrazione su PDF e PPTX **inventati** generati nei test (testo, titoli delle diapositive,
  immagini), test che provano che senza AI non parte nessuna chiamata esterna e che con l'AI nessun nome arriva
  al fornitore, e2e dell'API (bozza creata solo dopo la conferma, in `audit_log`; con l'AI `actorKind: 'agent'`),
  e2e di `apps/verifica`, poi `pnpm check`

Chiesto dall'umano il 21/11. Il docente ha le sue lezioni in PDF o in presentazione (PPT, PPTX): le carica nella
Didattica (DID-1) e, **su suo comando**, ne fa una bozza di prova da rivedere nel compositore. Niente parte da
solo: caricare un file non crea niente.

Fatto quando:

1. **Importare** un PDF o un PPTX nella Didattica come materiale (DID-1: antivirus, tipo letto dal contenuto,
   visibilità scelta dal docente, ritiro con motivo); il PPT vecchio si accetta se lo si sa leggere, altrimenti
   si chiede di salvarlo in PPTX o PDF, detto chiaro.
2. **Senza AI** (sempre disponibile): «Fai una bozza di prova» estrae il testo (pagine, titoli delle diapositive,
   elenchi) e le immagini, e li mostra al docente accanto al compositore: lui sceglie i pezzi e li trascina in
   esercizi (consegne, opzioni, brano, immagini come allegati di TOOL-50). L'estrazione avviene nel registro o
   nel browser, senza servizi esterni.
3. **Con AI** (facoltativa, spenta per iniziale, la accende la scuola e poi il docente): dal testo estratto il
   modello propone esercizi (scelta multipla, vero o falso, completa, aperte) secondo `docs/rules/privacy-ai.md`:
   nessun nome o dato identificativo nel testo mandato (il materiale di una lezione di solito non ne ha, ma si
   controlla e si toglie), fornitore dichiarato con dove tratta i dati, `actorKind: 'agent'`; il docente vede
   l'anteprima, cambia, toglie e **conferma**: solo allora la bozza entra nell'archivio come prova nuova.
4. La bozza ricorda da quale materiale viene (collegamento al materiale, non una copia), e gli argomenti si
   possono proporre come in TOOL-53.
5. Un'estrazione che fallisce lo dice e lascia il materiale com'è; niente testo perso in silenzio.
