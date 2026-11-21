# Integration notes: lane/doc (DOC-2)

No migrations: the catalog of the sources lives in code, no table was added.

## Voce per `docs/decisions.md`

### 20/11/2026 — Un catalogo solo delle fonti dei documenti, un riempimento solo (DOC-2)

**Decisione.** Le fonti dei campi precompilati sono un catalogo in codice
(`packages/domain/src/document-sources.ts`, `DOCUMENT_SOURCES`), non una tabella: ogni fonte ha un
codice stabile `<ambito>.<nome>` (si aggiungono, non si rinominano), l'oggetto a cui appartiene
(`school`, `teaching`, `class`, `person`, `project`, `trip`), il tipo che restituisce (`text`,
`number`, `date`, `list`, `table`) e i dati personali che porta (`none`, `staff_names`,
`student_names`). Un modello di un ambito usa le fonti degli oggetti che raggiunge
(`SOURCE_SCOPES_OF_TEMPLATE`: una cattedra raggiunge la sua classe e la scuola). Il riempimento è uno
solo e puro: `fillText` per i testi con `{segnaposto}` e `prefillDefinition` per i modelli di DOC-1;
il verbale di scrutinio, le dichiarazioni del personale e il programma svolto ci passano senza
cambiare risultato (i loro segnaposto di oggi, `{className}`, `{name}`, restano come alias dei codici,
perché le scuole li hanno salvati). L'API legge i dati in `apps/api/src/document-sources/source-reader.ts`
dentro `withTenant()`, solo sull'oggetto che chi compila può vedere; il dominio riceve i dati già letti.

**Perché.** Due motori di segnaposto diversi e una funzione per documento sarebbero diventati venti.
Un catalogo in codice si controlla con i test (ogni fonte ha un lettore, ogni codice è valido per un
modello) e il salvataggio di un modello rifiuta una fonte sconosciuta, di un altro ambito, di un tipo
che il campo non prende, o con nomi di studenti in un documento che leggono le famiglie.

**Privacy.** Nessuna fonte porta dati sanitari; dei BES solo il numero (`class.plans_count`, che conta e
non legge i piani); le uniche fonti con nomi di studenti (gli esiti dello scrutinio) non sono offerte
ai modelli (`inTemplates: false`) e servono solo al verbale.

**Differenza minima.** Il controllo dei segnaposto ora riconosce anche nomi con cifre, `_` e punti:
un testo di dichiarazione o di verbale con `{a_b}` o `{class.name}`, prima accettato e lasciato com'era,
ora è rifiutato come segnaposto sconosciuto al salvataggio. Il testo riempito non cambia.

**Da fare.** `class.projects` resta vuoto finché non ci sono i progetti (DOC-12); la distribuzione dei
livelli della primaria arriva con gli ordini di scuola; le assenze per materia con DOC-10; il rendiconto
precompilato degli incarichi (COMP-4) può passare dal catalogo con `person.*`.

## Riga per `docs/devlog.md`

- DOC-2: catalogo delle fonti dei documenti (`packages/domain/src/document-sources.ts`, 40 fonti in cinque
  ambiti) e un riempimento solo (`fillText`, `prefillDefinition`); verbale di scrutinio, dichiarazioni e
  programma svolto passano da qui con lo stesso risultato (test di confronto); i modelli di DOC-1
  rifiutano fonti sconosciute, di un altro ambito o del tipo sbagliato; API `GET /document-sources` e
  `POST /document-sources/prefill` con i permessi di chi compila. Test: dominio +29, API e2e +7. Resta:
  progetti (DOC-12), livelli della primaria, assenze per materia (DOC-10).

## Per `docs/gaps.md`

Chiudere DOC-2. Nessuna scheda nuova: ciò che resta è già in DOC-12, DOC-10 e nelle schede ORD.
