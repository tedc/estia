# TOOL-54 — «Crea i moduli»: la prova da compilare in linea, o le unità del programma?

- Priorità: P2
- Area: Strumenti separati › Verifica (registro)
- Modo: dentro il registro
- Livello: umano
- Chi: — (serve una decisione dell'umano: che cosa vuol dire «Crea i moduli»)
- File: l'archivio di TOOL-48, le regole della prova `packages/test-paper/src/correction.ts` (correzione delle
  chiuse), le proposte di voto `packages/db/src/schema/client-access.ts` (`grade_proposals`) e
  `apps/api/src/grade-proposals/`, il programma `packages/domain/src/documents.ts` (DOC-8, DOC-9)
- Esempio: nel vecchio strumento (`tools/verifiche`) non c'è un'esportazione verso Moduli Google né una
  versione in linea per gli studenti (cercato il 21/11: nessun riferimento a Forms o «Moduli»), quindi la
  richiesta non ricalca una funzione del vecchio
- Controllo: la decisione in `docs/decisions.md`; poi le schede che ne vengono

Chiesto dall'umano il 21/11: «crea i moduli». Le parole hanno due letture, e la scelta cambia tutto il lavoro.
In tutte e due vale la regola del 21/11: dentro il registro, **solo su comando del docente** (pulsante,
anteprima, conferma), niente di automatico.

**Lettura (a), probabile: la prova in linea per gli studenti.** Dalla prova dell'archivio il docente crea, con
un pulsante e un'anteprima, la versione da compilare nel registro (come un modulo Google, ma dentro il
registro): la classe o il gruppo scelto la apre in un intervallo di tempo, le risposte chiuse si correggono con
`packages/test-paper/src/correction.ts`, le aperte le corregge il docente in «Correggi», e i voti diventano
**proposte** che il docente conferma (mai voti scritti da soli). Servono: una tabella delle consegne e delle
risposte (`school_id`, RLS, solo in aggiunta), la vista dello studente accessibile, la fila B e la
semplificata per chi ne ha diritto (PDP, TOOL-24), e la scelta di che cosa fare con chi non consegna. È il
significato più probabile, perché «modulo» a scuola è di solito il modulo da compilare.

**Lettura (b): le unità del programma (moduli, UDA).** Dalle prove e dagli argomenti (TOOL-53) il docente
crea le unità di apprendimento del piano di lavoro (titolo, argomenti, competenze, prove collegate), come
proposta che rivede e conferma; finiscono nel piano di lavoro (DOC-9) e nel programma svolto (DOC-8).

Fatto quando: la lettura è scelta in `docs/decisions.md` e c'è una scheda (o due) per farla, con il modo
«dentro il registro».
