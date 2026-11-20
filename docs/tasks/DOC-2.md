# DOC-2 — Campi precompilati: un catalogo solo delle fonti dei dati

- Priorità: P0
- Area: Documenti › Motore dei modelli
- Livello: media
- Chi: —
- File: i due motori di segnaposto di oggi, `packages/domain/src/outcomes.ts` (verbale di scrutinio, CONF-10) e
  `packages/domain/src/staff-certificates.ts` (`DECLARATION_PLACEHOLDERS`, `checkDeclarationText`); il programma
  svolto in `packages/domain/src/documents.ts` (`taughtProgrammeDraft`); il rendiconto precompilato in
  `apps/api/src/compensation/reports.service.ts` (COMP-4)
- Esempio: `checkDeclarationText` (segnaposto chiusi in un elenco, riempiti in un passo solo)
- Controllo: test del dominio (ogni fonte, segnaposto sconosciuto rifiutato, campo vuoto se il dato manca), poi
  `pnpm check`

Deciso dall'umano il 20/11: automatizzare i documenti fatti a mano. Il registro ha già quasi tutti i dati che il
docente ricopia a mano. Oggi due motori diversi riempiono un testo con `{segnaposto}`. Va fatto un catalogo solo,
che usano i modelli di DOC-1.

Fatto quando:

1. **Un catalogo delle fonti** nel dominio (packages/domain/src/document-sources.ts, nuovo): ogni fonte ha un
   codice stabile, l'ambito in cui vale (cattedra, classe, persona, progetto, uscita) e il tipo che restituisce
   (testo, numero, data, elenco, tabella). Si aggiungono codici, non si rinominano.
2. **Fonti iniziali**: scuola, anno, classe, materia, docente, ore settimanali, ore svolte, argomenti delle
   lezioni firmate, compiti assegnati, lezioni con un tag (educazione civica, orientamento), composizione del
   consiglio, numero degli studenti, distribuzione di voti e livelli senza nomi, assenze in percentuale, libri
   adottati, uscite e progetti della classe, incarichi e ore della persona.
3. **Un riempimento solo**, puro: modello + dati → bozza. Le funzioni di oggi (verbale di scrutinio,
   dichiarazioni, programma svolto) passano da qui senza cambiare il risultato (test che lo provano).
4. **Nessun dato sanitario o nome di studente** nelle fonti di default, se non dove il modello lo chiede in
   chiaro e la visibilità lo permette (`docs/rules/privacy-ai.md`). Per i BES solo il numero o il rimando al PDP.
5. Chi legge i dati lo fa l'API, dentro `withTenant()`, con i permessi di chi compila: il dominio riceve i dati
   già letti.
