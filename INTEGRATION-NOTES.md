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

## Review (revisione avversaria, 21/11/2026)

Riletti i cinque punti di «Fatto quando» di `docs/tasks/DOC-2.md` contro il codice: sono fatti davvero
(catalogo con codici stabili, ambito, tipo e dati personali; le fonti iniziali, con `class.projects`
dichiaratamente vuoto; un riempimento puro con il test di confronto verbatim dei tre motori di prima;
nessun dato sanitario; lettura nell'API dentro `withTenant()` sull'oggetto che chi compila vede).
Nessuna tabella nuova, quindi nessuna migrazione e nessun test RLS da aggiungere; gli enumerati nuovi
sono in fondo (`TEMPLATE_PROBLEMS`, `vocabulary.ts`), nulla rinominato.

Corretto (commit `fix(api)` su questo ramo, con test e2e che fallisce senza la correzione):

- **`class.plans_count` contava anche PFI e PFP.** Contava ogni piano dell'anno, mentre la fonte dice
  «Studenti con PDP o PEI»: in un professionale ogni studente ha un PFI, quindi il numero dei BES nel
  documento sarebbe stato quello della classe intera; un PFP (studente-atleta) non è un BES. Ora conta
  solo `pei` e `pdp`. Test: un PFI inserito non cambia il conteggio (0), un PDP lo porta a 1.
- **Una «persona» poteva essere un genitore o uno studente.** L'ambito `person` controllava solo che
  l'id fosse un membro della scuola: la presidenza poteva precompilare `person.name` su un genitore,
  cioè un nome della famiglia sotto una fonte marcata `staff_names` (e quindi ammessa nei documenti
  che leggono le famiglie). Ora l'oggetto deve avere un ruolo del personale (`staff.member`);
  altrimenti `404 document_object_not_found`. Test e2e sul genitore.
- `docs/data-model.md`: precisato che `class.plans_count` conta PEI e PDP, non PFI né PFP.

Non corretto, da sapere:

- **`filledBy` del modello non è controllato nella precompilazione.** Un docente della classe può
  ottenere la bozza di un modello di classe che compila solo il coordinatore; vede comunque solo dati
  dell'oggetto che può già vedere, quindi non c'è fuga di dati. Il controllo di chi compila spetta alla
  creazione del documento (DOC-3), che deve farlo.
- **`class.trips` include le uscite proposte e non ancora approvate** (`approvedAt` nullo), escluse
  solo le annullate. Per una relazione finale andrebbero solo le approvate; per una programmazione
  anche le proposte. Scelta lasciata aperta: se serve, una seconda fonte (`class.trips_approved`).
- **La «differenza minima» sui segnaposto** (`{a_b}` ora rifiutato al salvataggio) vale anche per un
  testo già salvato dalla scuola: al prossimo salvataggio delle impostazioni la scuola deve correggere
  quel segnaposto, che prima finiva tale e quale nel documento. Il testo riempito non cambia; lo
  ritengo un miglioramento, ma è un cambiamento di comportamento dell'API da citare nel diario.
- `teaching.grade_distribution` prende i voti della materia e del docente degli studenti iscritti alla
  classe in qualunque momento dell'anno: uno studente trasferito da un'altra classe dello stesso docente
  porta con sé i voti presi là (i voti non hanno la classe). Caso raro, non corretto.
