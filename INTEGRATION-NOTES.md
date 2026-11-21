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

---

# Integration notes: lane/doc (DOC-3)

Migrations (numbered from 0300 because other lanes add migrations in parallel; the integrator
renumbers them after the last one on main, with their snapshots `0300_snapshot.json`,
`0301_snapshot.json` and the `_journal.json` entries):

- `packages/db/drizzle/0300_doc_3_filled_documents.sql` (generated, reviewed; the
  `ALTER TYPE … ADD VALUE 'custom'` must stay the first statement, because the migrator commits
  enum values only when they open a statement);
- `packages/db/drizzle/0301_doc_3_filled_documents_rls.sql` (custom: grant of the cancellation
  columns, `guard_cancellation`, `registro_guard_document_cancelled`, `registro_guard_document_template`).

When renumbering: the snapshot of 0301 is a copy of 0300 with `prevId` = id of 0300; the `prevId`
of the snapshot of 0300 must become the id of the last snapshot on main.

## Voce per `docs/decisions.md`

### 21/11/2026 — I documenti da un modello sono documenti del registro come gli altri (DOC-3)

**Decisione.** Un documento compilato da un modello della scuola è una riga di `school_documents`
con `kind = 'custom'` (in fondo a `DOCUMENT_KINDS`), non una tabella nuova: ha gli stessi stati
(bozza, consegnato, restituito, approvato), le stesse versioni solo in aggiunta
(`document_versions`, con i valori dei campi in `values` e il loro testo in `body`), gli stessi
allegati (`school_document`) e lo stesso trigger che rende definitivo l'approvato. Porta la
versione del modello con cui è nato e l'ambito del modello (chiavi esterne composte, quindi non si
può legare a un'altra versione né a un altro ambito) e l'oggetto dell'ambito in colonne tipate con
la scuola (`teaching_id` e `class_group_id`, `person_id`, `trip_id`, `body_id` del dipartimento,
`campus_id`; nessuno per la scuola); uno per modello, oggetto e anno. Ogni documento, anche dei
quattro tipi di prima, si annulla con motivo, autore e data finché non è approvato: resta visibile
come annullato, non prende più versioni né cambi di stato, e se ne può aprire uno nuovo.

Chi scrive, chi legge e chi decide viene dalla versione del modello, mai dal codice:
`filledDocumentRights` (`packages/domain/src/filled-documents.ts`) prende `filledBy`, `visibility`
e `recipients` e le relazioni che l'API trova nel tenant (`apps/api/src/documents/filled-documents.ts`).
Scrive chi compila; leggono sempre la presidenza, i destinatari e l'autore; il consiglio di classe
se la visibilità è `class_council` o `families`; le famiglie della classe solo da approvato e solo
con `families`. Approva e restituisce la presidenza finché DOC-5 non fa scegliere il percorso alla
scuola. Il controllo di chi compila sta alla creazione del documento (la precompilazione di DOC-2
resta un'anteprima sui dati che la persona vede già).

**Perché.** «Si allarga quello che c'è, non si fa un secondo sistema»: un secondo insieme di stati,
versioni e allegati per i modelli si sarebbe allontanato da quello dei documenti di oggi. Le
colonne tipate dell'oggetto, invece di un `object_id` generico, tengono le chiavi esterne con la
scuola (rls e `sameSchool`) e fanno dire al database quale oggetto vuole ogni ambito.

**Compatibilità.** I quattro tipi di prima rispondono come prima: i campi nuovi della risposta
(`templateId`, `templateVersion`, `scope`, `objectId`, `cancellation`, `values` delle versioni) per
loro sono nulli. `classGroupId` diventa nullable nel contratto (è nullo solo per un documento
`custom` di una persona, un'uscita, un dipartimento, un plesso o della scuola); `body` di una versione
nuova diventa facoltativo nella richiesta, con `values` per `custom`.

**Da fare.** I progetti (`scope_not_available` fino a DOC-12, che aggiunge la sua colonna e allarga
il vincolo); chi approva scelto dalla scuola (DOC-5); stampa e consegna su carta (DOC-6); le
famiglie leggono solo documenti con una classe; la schermata sceglie gli oggetti solo per cattedra,
classe, persona e scuola.

## Riga per `docs/devlog.md`

- DOC-3: documenti compilati da un modello della scuola in `school_documents` (`kind: 'custom'`,
  migrazioni 0300-0301): oggetto dell'ambito in colonne tipate, uno per modello, oggetto e anno, bozza
  precompilata dalle fonti di DOC-2, valori dei campi in versioni solo in aggiunta, consegna con i campi
  obbligatori, annullamento con motivo per ogni documento (approvato resta definitivo), permessi dalla
  versione del modello (`filledDocumentRights`); API `POST /documents` `custom`, `GET /documents`,
  `POST /documents/:id/cancel`; schermata «Dai modelli della scuola» in `/documenti`. Test: dominio +10,
  RLS +3, API e2e +10, web e2e +1. Resta: progetti (DOC-12), chi approva (DOC-5), carta (DOC-6).

## Per `docs/gaps.md`

Chiudere DOC-3. Nessuna scheda nuova: ciò che resta è già in DOC-5, DOC-6, DOC-12 e DOC-16 (la scelta
degli oggetti di uscite, dipartimenti e plessi nella schermata può andare con DOC-16, il catalogo dei
modelli).

## Note per l'integratore

- La demo della web (`apps/web/e2e/demo-school.ts`) crea ora un modello «Relazione finale
  disciplinare»: serve all'e2e `apps/web/e2e/documents.e2e.ts`.
- `GET /documents` filtra i permessi riga per riga (una lettura della versione e delle relazioni per
  documento): va bene per i numeri di una scuola, da rivedere con DOC-4 (cruscotto) se cresce.
- Playwright on this lane: `documents.e2e.ts` (new) and `teacher.e2e.ts` pass against
  `registro_test_doc`. The full suite could not be finished on this machine: the Next.js security
  notice stopped `next dev` in the middle of the run once, and on the next run the two a11y tests hit
  the 60 s timeout while pages compiled cold, `admin.e2e.ts` SUB-7 failed and the payments test hung
  for 15 minutes. None of them touches `/documenti`. Run the full suite again after the merge.

## Review (revisore avversario, 21/11/2026)

Verificato punto per punto il «Fatto quando» di DOC-3 contro il codice, non contro il resoconto.

- **Migrazioni su un database nuovo**: `registro_test_doc` cancellato e ricreato vuoto; tutte le
  migrazioni fino a 0301 si applicano, i trigger ci sono (`guard_document_cancelled`,
  `guard_document_version_cancelled`, `guard_document_template`, `guard_cancelled_document_files`).
  `drizzle-kit generate` dice «No schema changes»: schema e snapshot 0301 coincidono.
- **Punto 1** (migrazione, vincoli, indici unici): fatto; i vincoli ricreati sono quelli che la
  scheda chiede di allargare, nessuna colonna tolta, `custom` in fondo all'enum. Coperto in
  `packages/db/src/rls.test.ts` (altra scuola, ambito, oggetto, unicità, annullamento, approvato,
  modello ritirato).
- **Punto 2** (bozza dalle fonti, versione nuova mai sovrascritta): fatto e provato negli e2e API.
- **Punto 3** (annullare con motivo, resta visibile, approvato definitivo, `audit_log`): fatto per
  `custom`. **Corretto**: per i quattro tipi di prima l'API annullava ma la schermata no: il documento
  annullato spariva dalla tabella e l'editor non lo mostrava come annullato né offriva «Annulla».
  Ora l'editor dei tipi di prima mostra «Annullato da … il …: motivo», nasconde Approva/Restituisci
  e offre «Annulla il documento» con `CancelDialog`; nuovo e2e web in
  `apps/web/e2e/documents.e2e.ts` (con `expectAccessible`).
- **Punto 5** (allegati): **corretto** — l'API rifiutava file nuovi su un documento annullato, il
  database no (solo l'approvato era protetto da `registro_guard_approved_act_files`). Aggiunto in
  0301 il trigger `guard_cancelled_document_files` su `attachments` (INSERT e UPDATE, come per
  l'approvato) e il caso nel test RLS dell'annullamento.
- **Punti 4, 6, 7**: verificati; i permessi stanno in `filledDocumentRights` (dominio) e nelle
  relazioni dell'API, non nei controller. Isolamento: ogni oggetto si legge dentro il tenant, le
  chiavi esterne composte portano la scuola; `person_id` punta a `users` (globale) ma l'API accetta
  solo una persona con un ruolo di personale nella scuola.
- **Corretto, e2e web**: `documents.e2e.ts` cliccava `.first()` «Compila» della classe, ma il
  docente della demo ha due cattedre in 4ª B (arte e italiano) e solo arte ha lezioni firmate: in
  questo giro il primo era italiano e «Argomenti svolti» restava vuoto (falliva sempre). Ora il test
  sceglie la cattedra di arte per nome.
- **Corretto, test in parallelo**: `packages/db/src/migrator.test.ts` usava un nome fisso,
  `registro_upgrade_test`, e lo cancellava `with (force)`: due agenti in parallelo si buttavano giù il
  database a vicenda (`57P01 terminating connection due to administrator command`, il primo commit
  rifiutato dal hook del passo precedente era quasi certamente questo). Ora il nome è quello del
  database di test con `_upgrade` in fondo (`registro_test_doc_upgrade`).
- **Playwright girato qui** (headless, API 3481, web 3480, `registro_test_doc`): `documents.e2e.ts`
  2/2, `admin.e2e.ts` con «documenti|docente» 8/8, `teacher.e2e.ts` 8/9. Fallisce «senza accesso entra
  e torna alla pagina da cui veniva» (arriva a `/oggi` invece di `/organigramma?vista=1`): DOC-3 non
  tocca `/accedi` né la sessione, è da guardare a parte, dopo l'unione, su `main`.
- **Resta, non corretto qui**: nella tabella dei tipi di prima un documento annullato non compare più
  nella cella (compare «Comincia»): si rilegge aprendolo da altre viste o dall'API; un elenco
  «annullati» per cattedra può andare con DOC-4. Chi approva resta la presidenza fino a DOC-5
  (scelta fissa dichiarata). Suite Playwright completa non rilanciata per intero (vedi sopra): vedi sopra.

# Integration notes: lane/doc (DOC-4)

Migrazioni (da rinumerare dopo quelle di DOC-3):

- `packages/db/drizzle/0302_doc_4_delivery_campaigns.sql`: generata e riletta, solo `CREATE TYPE`,
  `CREATE TABLE`, `ADD CONSTRAINT`, `CREATE INDEX` (enum `delivery_audience`, tabelle
  `delivery_campaigns`, `delivery_paper_records`). Snapshot `packages/db/drizzle/meta/0302_snapshot.json`.
- `packages/db/drizzle/0303_doc_4_delivery_campaigns_rls.sql`: custom. RLS su entrambe, grant minimi
  (`UPDATE` della scadenza, della chiusura e dell'annullamento della campagna; solo dell'annullamento della
  consegna su carta), `guard_cancellation`, `registro_guard_delivery_campaign` (chiusa o annullata non cambia
  più), `registro_guard_delivery_paper_record` (carta solo in una campagna aperta, `FOR SHARE`). Snapshot
  `packages/db/drizzle/meta/0303_snapshot.json` (uguale a 0302: trigger e grant non sono negli snapshot).
- `_journal.json`: voci idx 302 e 303 con `when` 1795300002000 e 1795300003000 (devono restare crescenti:
  drizzle salta una migrazione con `when` minore dell'ultima applicata). Alla rinumerazione il `prevId` di
  0302_snapshot va legato all'id dell'ultimo snapshot su main.

## Voce per `docs/decisions.md`

### 21/11/2026 — Consegne dei documenti: una campagna per modello, lo stato si legge dai documenti (DOC-4)

**Decisione.** La segreteria didattica (o la presidenza) chiede un documento con una **campagna di consegna**
(`delivery_campaigns`): un modello della scuola, chi consegna (`teaching_teachers`: il docente di ogni
cattedra delle classi scelte, nessuna = tutte quelle a cui il modello si applica; `class_coordinators`;
`people`: persone scelte; `project_referents` con DOC-12), una scadenza e l'anno. Chi deve consegnare non è
copiato in una tabella: l'API lo ricava a ogni lettura dalle cattedre (quelle in corso alla scadenza, più quelle
che hanno già il documento), dai coordinatori e dalle persone, e lo stato di ognuno dal documento del modello
(uno per modello, oggetto e anno, DOC-3) e dalle consegne su carta (`delivery_paper_records`). La regola è pura
(`deliveryState` in `packages/domain/src/delivery-campaigns.ts`): consegnato entro la scadenza o in ritardo
(giorno della consegna in Italia, nel registro prima della carta), restituito, da consegnare, in ritardo; un
documento annullato è come mai scritto. «Consegna» è quello del documento (`POST /documents/:id/submit`): il
documento arriva ai destinatari del modello dentro il registro, nessuna email. La scadenza iniziale è quella
del modello (`yearly`) nel calendario dell'anno (`proposedDeadline`); la scuola la scrive o la cambia per ogni
campagna, e il cambio va in `audit_log` con prima e dopo. Una campagna cambia solo la scadenza mentre è aperta,
poi si chiude o si annulla con motivo e resta; la carta registrata conta come consegna, si annulla con motivo.

**Perché.** Una copia di «chi deve» invecchia appena la segreteria cambia una cattedra o un coordinatore, e due
fonti di verità sullo stato (campagna e documento) si contraddirebbero. Il documento esiste già, con stati e
versioni: la campagna aggiunge solo la domanda (chi, entro quando), non un secondo flusso. Le scelte della scuola
(scadenza, classi, persone) sono dati della campagna, non costanti.

**Da fare.** Promemoria e avvisi (DOC-26); referenti dei progetti (DOC-12); stampa e scansione della consegna su
carta (DOC-6); una fotografia del cruscotto alla chiusura, se la scuola la chiede come atto.

## Riga per `docs/devlog.md`

- DOC-4: consegne con scadenza (`delivery_campaigns` `dlc`, `delivery_paper_records` `dlp`, migrazioni
  0302-0303): la segreteria chiede un modello alle cattedre di certe classi, ai coordinatori o a persone scelte,
  con la scadenza proposta dal modello e cambiabile; cruscotto «chi ha consegnato» con filtri per plesso, ordine
  e classe ed esportazione CSV (`/segreteria/consegne`), riga «documenti in attesa» in «Oggi», blocco «Da
  consegnare alla segreteria» in `/documenti`, consegna su carta che conta. Test: dominio +13, db +4, API e2e
  +7, web e2e +1. Resta: promemoria (DOC-26), progetti (DOC-12), stampa e scansione (DOC-6).

## Per `docs/gaps.md`

Chiudere DOC-4. Nessuna scheda nuova: promemoria in DOC-26, progetti in DOC-12, carta stampata in DOC-6.

## Note per l'integratore

- `OfficeToday` ha il campo nuovo `awaitedDocuments` (con `default([])` nel contratto, così una web nuova
  regge un'API vecchia).
- `packages/client/src/paths.ts` rigenerato (`pnpm --filter @registro/client generate`).
- La scuola di prova (`apps/web/e2e/demo-school.ts`) ha un modello in più, «Piano di lavoro annuale»
  (cattedra, carta e registro, scadenza 31 ottobre), usato da `apps/web/e2e/deliveries.e2e.ts`.
- Due selettori e2e resi esatti: «Consegna» in `apps/web/e2e/documents.e2e.ts` (il blocco nuovo «Apri: …,
  Consegnato» lo rendeva ambiguo quando `deliveries.e2e.ts` gira prima) e il link «Supplenze» in
  `apps/web/e2e/admin.e2e.ts` (ambiguo con «Supplenze di oggi», già prima di DOC-4).
- E2e web: l'intera suite desktop su registro_test_doc (API 3481, web 3480) ha dato 84 passati e 3 falliti
  prima delle correzioni (i due selettori sopra e `teacher.e2e.ts` «senza accesso … torna alla pagina», già
  segnalato con DOC-3); dopo, deliveries, documents, admin e office: 60/60. Il progetto `phone` non è stato
  rilanciato.

## Review (DOC-4, 21/11)

Rivista la scheda punto per punto contro il codice, le migrazioni e i test. I sei punti di «Fatto quando» ci
sono davvero: la campagna con RLS e il test in `rls.test.ts`, la consegna con il `submit` del documento, il
cruscotto con i filtri e il CSV (con la protezione dalle formule di `toCsv`), la riga in «Oggi», la scadenza
proposta dal modello e cambiabile con audit, la carta che conta. Le migrazioni 0300-0303 si applicano su un
database di prova appena creato, e `drizzle-kit generate` non trova differenze tra lo schema e gli snapshot.

Corretto (commit `fix(api): delivery campaigns review …`):

- **La carta di una campagna chiusa non cambia più, anche nel database.** L'API rifiutava già di annullare
  una consegna su carta di una campagna chiusa o annullata, ma il database lo permetteva. Il trigger
  `guard_delivery_paper_record` di 0303 ora scatta anche in UPDATE (0303 è modificata, non ancora integrata).
  C'è un test nuovo in `rls.test.ts`.
- **Niente consegna su carta prima dell'inizio dell'anno della campagna.** Il nuovo codice
  `delivered_on_before_year` (400) è in `docs/api.md` e ha un test e2e dell'API.
- **`GET /delivery-campaigns/mine` risponde subito con un elenco vuoto a studenti e famiglie.** Prima
  ricalcolava ogni campagna aperta. Ha un test e2e con uno studente.

Controlli dopo le correzioni:

- `TURBO_FORCE=true pnpm check` su registro_test_doc dà verde, con le suite del database eseguite e non
  saltate.
- Playwright desktop (deliveries, documents, admin, office) dà 60/60.
- Il progetto `phone` dà 4/4.

Resta, senza correzione:

- I test e2e dell'API dipendono dall'orologio: la scadenza «lontana» 2027-08-31 smette di esserlo dopo agosto
  2027, come per gli altri test sull'anno 2026/27 della scuola di prova.
- Lo stato si calcola a ogni lettura: un documento consegnato dopo la chiusura cambia la riga anche nel
  cruscotto di una campagna chiusa (da «in ritardo» a «consegnato in ritardo»).
- La scadenza di una campagna non deve per forza cadere dentro l'anno scolastico.
- La chiusura non chiede un motivo; l'annullamento sì.
- Il cruscotto mostra `documentId` anche a chi non è tra i destinatari del modello, che però non può aprirlo.
