# Documenti automatici: un motore di modelli per ogni documento della scuola (20/11/2026)

## La decisione

Due indicazioni dell'umano del 20/11:

- **Ogni ordine di scuola**: infanzia, primaria, secondaria di primo e di secondo grado, CPIA e istruzione degli
  adulti, istituti comprensivi e omnicomprensivi con più ordini in una scuola. Non solo le superiori.
- **Ogni documento fatto a mano fuori dal registro va automatizzato**: «nelle scuole molta documentazione
  cartacea viene servita separatamente in docs da scaricare sul sito e inviare via mail: va automatizzato
  qualsiasi processo di compilazione documenti e invio a segreteria didattica. Per dire: il piano di lavoro, il
  programma svolto, ma ogni forma di documento che si fa (progetti, richieste di uscite, pianificazioni uscite:
  cerchiamo di ridurre all'osso l'uso di documenti fatti a mano esternamente)».

Questo piano riguarda la seconda. La prima tocca il modello dei dati (ordine di scuola, classi, scale di
valutazione, modelli PEI per ordine) e ha le sue schede; qui i modelli hanno già il campo «ordini di scuola» e lo
usano quando l'ordine esiste.

## Il principio

**Un motore solo, non una funzione per documento.**

1. **La scuola definisce i modelli**: sezioni, campi tipati, quali campi riempie il registro e da quale fonte,
   chi compila, per quali classi, corsi e ordini, scadenza, chi riceve, firme richieste, protocollo sì/no, albo
   sì/no, visibilità. Il registro offre **modelli iniziali** che ogni scuola copia e cambia (nessuna scelta della
   scuola fissa nel codice).
2. **Il docente compila nel registro** con i dati già messi (argomenti firmati, cattedre, libri, voti senza
   nomi, ore). Cambia quello che vuole; ogni salvataggio è una versione nuova.
3. **La consegna va alla segreteria didattica dentro il registro**, senza email, con un cruscotto di chi ha
   consegnato e chi manca e con promemoria.
4. **Gli atti firmati non cambiano**: si annullano con motivo, autore e data, mai si cancellano. Tutto in
   `audit_log`.
5. **La carta resta possibile**: si stampa il documento o il modulo vuoto, si registra la consegna su carta, si
   allega la scansione (`ActChannel`, `paperRecordColumns()`, foglio stampabile).
6. **L'AI propone, la persona decide**: AI facoltativa, spenta all'inizio, solo dati senza nomi, mai sui modelli
   riservati.

Il prefisso `DOC-*` era riservato in `docs/plans/2026-10-27-segreteria-digitale.md` alla gestione documentale
(fascicoli, firma digitale, conservazione). Il motore dei modelli è gestione documentale anche lui: lo si usa
con consapevolezza. Le schede su fascicoli, firma digitale qualificata e conservazione, quando si scrivono,
continuano la numerazione dopo DOC-26.

## Inventario dei documenti

Ogni scuola ha la sua modulistica; lo schema si ripete: il docente scarica un .docx dal sito, lo compila, lo
manda per email alla segreteria didattica, alla funzione strumentale o al coordinatore. Fonti in fondo; le norme
non verificate sono in DOC-22.

| Documento                                  | Ordine                    | Chi → a chi                                 | Quando                | Dati che mette il registro                                      | Scheda         |
|--------------------------------------------|---------------------------|---------------------------------------------|-----------------------|-----------------------------------------------------------------|----------------|
| Piano di lavoro annuale                    | primaria, sec. I, sec. II | docente → coordinatore, segreteria          | ottobre-novembre      | cattedra, ore, libri adottati, periodi, scelte del dipartimento | DOC-9          |
| Programmazione di sezione                  | infanzia                  | team di sezione → presidenza                | ottobre               | sezione, bambini per età (numero)                               | DOC-11         |
| Programmazione di team settimanale         | primaria                  | team → verbale                              | ogni settimana        | presenze, argomenti delle lezioni                               | DOC-11, ORD-18 |
| Programmazione coordinata di classe        | sec. I, sec. II           | coordinatore → consiglio → segreteria       | ottobre-novembre      | composizione del consiglio, quadro della classe                 | DOC-18         |
| Programma svolto                           | sec. I, sec. II, CPIA     | docente (e rappresentanti) → segreteria     | fine anno             | argomenti firmati, compiti, tag, ore svolte                     | DOC-8          |
| Relazione finale disciplinare              | primaria, sec. I, sec. II | docente → coordinatore, scrutinio           | prima dello scrutinio | obiettivi del piano, voti o livelli senza nomi, assenze, ore    | DOC-10         |
| Relazione coordinata del coordinatore      | primaria, sec. I, sec. II | coordinatore → consiglio, presidenza        | scrutinio finale      | parti dei docenti, statistiche, esiti                           | DOC-10         |
| Documento del 15 maggio                    | ultimo anno sec. II, CPIA | consiglio → albo                            | entro il 15 maggio    | consiglio, programmi svolti, educazione civica                  | DOC-10         |
| Documento di passaggio fra ordini          | infanzia, primaria        | team → scuola di destinazione               | maggio-giugno         | livelli, frequenza                                              | DOC-18, ORD-21 |
| Scheda iniziale di progetto                | tutti                     | referente → FS, presidenza, DSGA; collegio  | settembre-ottobre     | classi, docenti, fondi del MOF                                  | DOC-12         |
| Registro presenze e relazione del progetto | tutti                     | referente → DSGA, presidenza                | durante, giugno       | presenze, ore per docente, spesa                                | DOC-24         |
| Monitoraggio dei progetti                  | tutti                     | referente → FS                              | maggio-giugno         | progetto, classi                                                | DOC-24         |
| Piano annuale delle uscite                 | tutti                     | consigli → collegio, consiglio d'istituto   | autunno               | classi parallele, uscite proposte                               | DOC-25         |
| Richiesta di uscita                        | tutti                     | docente referente → FS, presidenza          | 15-30 giorni prima    | classi, alunni, orario del giorno, accompagnatori               | DOC-13         |
| Nomina degli accompagnatori                | tutti                     | presidenza → accompagnatore                 | prima dell'uscita     | uscita, partecipanti                                            | DOC-14         |
| Relazione a consuntivo dell'uscita         | tutti                     | responsabile → presidenza                   | dopo il ritorno       | presenti, accompagnatori, ore, costo                            | DOC-14         |
| Relazione della funzione strumentale       | tutti                     | FS o referente → collegio, presidenza       | giugno                | incarico, ore, attività                                         | DOC-18         |
| Richiesta di acquisto, guasto, esperto     | tutti                     | docente o ATA → DSGA, presidenza            | quando serve          | plesso, aula, orario della classe                               | DOC-19         |
| Infortunio, bullismo, disagio              | tutti                     | docente → segreteria, presidenza, referente | subito                | classe, ora, docente in servizio                                | DOC-20         |
| Moduli da chi non ha account               | tutti                     | esperto, agenzia, ente → segreteria         | quando serve          | nessuno                                                         | DOC-15         |

Restano dove sono, già nel registro: PEI e PDP (`apps/api/src/student-plans`), autorizzazioni delle famiglie
(`apps/api/src/consents`), richieste del personale (`apps/api/src/staff-requests`), rendiconto degli incarichi
(`apps/api/src/compensation`), adozione dei libri (`apps/api/src/textbooks`), verbali delle sedute
(`apps/api/src/bodies`), certificazione delle competenze (`apps/api/src/competences`, per gli altri ordini in
ORD-15), Patto formativo del CPIA (ORD-24).

## Cosa c'è oggi

| Pezzo                                  | Dove                                                                                 | Cosa serve al motore                                |
|----------------------------------------|--------------------------------------------------------------------------------------|-----------------------------------------------------|
| Documenti del docente, quattro tipi    | `packages/db/src/schema/documents.ts`, `apps/api/src/documents/documents.service.ts` | stati, versioni solo in aggiunta, restituzione      |
| Bozze dai dati                         | `packages/domain/src/documents.ts`                                                   | esempio di fonte (programma svolto)                 |
| Segnaposto della scuola, due motori    | `packages/domain/src/outcomes.ts`, `packages/domain/src/staff-certificates.ts`       | da unire in un catalogo solo (DOC-2)                |
| Sezioni in jsonb, scadenze, promemoria | `packages/db/src/schema/student-plans.ts`, `apps/api/src/worker/plan-reminders.ts`   | modello da copiare per definizione e promemoria     |
| Moduli delle famiglie con scadenza     | `packages/db/src/schema/consents.ts`, `apps/api/src/consents`                        | «chi ha risposto», canale su carta, cedolini        |
| Uscite e viaggi                        | `packages/db/src/schema/trips.ts`, `apps/api/src/trips/trips.service.ts`             | si allarga, non si duplica (DOC-13, DOC-14)         |
| PDF                                    | `apps/api/src/common/pdf.ts`                                                         | base del renderer generico (DOC-7)                  |
| Carta                                  | `apps/web/src/components/print-sheet.tsx`, `apps/api/src/common/paper-records.ts`    | stampa, consegna su carta, annullamento (DOC-6)     |
| Allegati e archiviazione               | `packages/db/src/schema/attachments.ts`, `apps/api/src/storage/storage.ts`           | scansioni, PDF generati, preventivi                 |
| Antivirus sui file caricati            | `apps/api/src/storage/virus-scanner.ts`                                              | file da chi non ha account (DOC-15), .docx (DOC-17) |
| Protocollo e albo                      | `apps/api/src/protocol/register.ts`, `apps/api/src/albo/albo.service.ts`             | protocollo e pubblicazione facoltativi (DOC-5)      |
| Avvisi e promemoria                    | `apps/api/src/common/notify.ts`, `packages/domain/src/vocabulary.ts`                 | tipo nuovo in fondo a `NOTIFICATION_KINDS`          |
| Chi decide                             | `apps/api/src/staff-requests/decider.ts`                                             | decisore scelto dalla scuola (DOC-5, DOC-19)        |
| Incarichi e fondi                      | `packages/db/src/schema/compensation.ts`                                             | budget e rendiconto dei progetti (DOC-12)           |
| Impostazioni della scuola              | `apps/api/src/school-settings/criteria.ts`                                           | valori iniziali; i modelli stanno in una tabella    |

Cose fisse da togliere lungo la strada: il documento del 15 maggio solo per le classi con `level` 5
(`level !== 5` in `apps/api/src/documents/documents.service.ts`, ORD-28), il vincolo `school_documents_scope_check`, i tipi chiusi di
`DOCUMENT_KINDS` (si aggiunge in fondo, non si rinomina).

## Le schede, in ordine

| Ordine | Scheda | Titolo                                                               | Livello   | Dipende da            |
|--------|--------|----------------------------------------------------------------------|-----------|-----------------------|
| 1      | DOC-1  | Modelli di documento della scuola: tabella, versioni e RLS           | difficile | —                     |
| 2      | DOC-2  | Campi precompilati: un catalogo solo delle fonti dei dati            | media     | —                     |
| 3      | DOC-3  | Documenti compilati da un modello, per ogni ambito                   | difficile | DOC-1, DOC-2          |
| 4      | DOC-4  | Consegne con scadenza e cruscotto della segreteria didattica         | difficile | DOC-3                 |
| 4b     | DOC-26 | Promemoria e avvisi delle consegne                                   | media     | DOC-4                 |
| 5      | DOC-16 | Il catalogo dei modelli della scuola al posto della «modulistica»    | media     | DOC-1, DOC-3          |
| 6      | DOC-18 | I modelli iniziali che il registro offre a ogni scuola               | media     | DOC-1, DOC-2          |
| 7      | DOC-6  | Documenti su carta: stampa, consegna su carta e scansione            | media     | DOC-3                 |
| 8      | DOC-5  | Il percorso del documento: approvazione, delibera, protocollo, albo  | difficile | DOC-3                 |
| 9      | DOC-7  | Il documento in PDF, DOCX e ODT                                      | media     | DOC-3                 |
| 10     | DOC-8  | Programma svolto completo e presa visione dei rappresentanti         | media     | DOC-2, REG-17         |
| 11     | DOC-9  | Piano di lavoro precompilato                                         | media     | DOC-2, DOC-3          |
| 12     | DOC-10 | Relazione finale, relazione del coordinatore e 15 maggio a parti     | media     | DOC-9, ORD-28         |
| 13     | DOC-13 | Uscite: richiesta completa, delibera e approvazione                  | difficile | DOC-3, DOC-5          |
| 13b    | DOC-25 | Uscite: piano annuale delle uscite                                   | media     | DOC-4, DOC-13         |
| 14     | DOC-14 | Uscite: nomina degli accompagnatori e relazione a consuntivo         | media     | DOC-13                |
| 15     | DOC-12 | Progetti del PTOF: scheda iniziale, budget e collegamento al MOF     | difficile | DOC-3, DOC-5          |
| 15b    | DOC-24 | Progetti: presenze, relazione finale, rendiconto e monitoraggio      | media     | DOC-12, DOC-4         |
| 16     | DOC-11 | Programmazione di team della primaria e di sezione dell'infanzia     | media     | DOC-3, ORD-16, ORD-18 |
| 17     | DOC-19 | Richieste e segnalazioni ordinarie come modelli                      | media     | DOC-5                 |
| 18     | DOC-20 | Segnalazioni riservate: infortunio, bullismo, disagio                | difficile | DOC-3                 |
| 19     | DOC-15 | Un modulo compilabile da un collegamento, per chi non ha un account  | difficile | DOC-3                 |
| 20     | DOC-17 | Importare un .docx della scuola come punto di partenza di un modello | difficile | DOC-16                |
| 21     | DOC-21 | Bozza delle parti descrittive proposta dall'AI, senza nomi           | difficile | DOC-2                 |
| —      | DOC-22 | Verificare norme e scadenze citate nei modelli                       | umano     | prima di DOC-18       |
| —      | DOC-23 | Un docente e una segreteria didattica provano i modelli iniziali     | umano     | DOC-4, DOC-18         |

Schede che esistono e si richiamano, senza duplicarle: HYB-1, HYB-2, HYB-6, HYB-7, HYB-9 (forme ibride),
FUP-6, FUP-73, CONF-6 (uscite), PLAN-6, FUP-19 (scadenze e promemoria), COMP-4, FUP-74 (rendiconto
precompilato), REG-3, REG-17 (argomenti delle lezioni), CONF-10, FUP-32 (modelli dei verbali), PERS-11
(dichiarazioni), ADM-1 (rilettura della segreteria); per gli ordini di scuola ORD-16 (interclasse e
intersezione), ORD-18 (team della primaria), ORD-20 e ORD-21 (infanzia), ORD-24 (Patto formativo del CPIA),
ORD-27 (regole delle uscite per ordine), ORD-28 (i modelli seguono l'ordine della classe).

## Fonti (ricerca del 20/11)

- Adempimenti di fine anno di un istituto comprensivo (relazioni caricate sul registro):
  https://www.scuolacalo.edu.it/wp-content/uploads/2026/06/Circolare-248-adempimenti-finali-2025-26-2.pdf
- Uscite con moduli A–D e scheda di progetto con scheda finanziaria:
  https://iccapuanapardo.edu.it/circolare/circ-n-134-uscite-didattiche-visite-guidate-e-viaggi-distruzione/ e
  https://iccapuanapardo.edu.it/wp-content/uploads/2025/09/SCHEDA-Progetti-per-lampliamento-dellOfferta-Formativa-a.s.-2025_26.pdf
- Programma svolto alle superiori e come atto d'ufficio:
  https://www.orizzontescuola.it/adempimenti-fine-anno-scolastico-2020-2021-docenti-superiori-in-allegato-tutta-la-modulistica-e-circolari/ e
  https://www.tecnicadellascuola.it/adempimenti-finali-dei-docenti-bisogna-redigere-i-programmi-svolti
- Relazioni finali e relazioni delle funzioni strumentali:
  https://www.orizzontescuola.it/adempimenti-fine-anno-secondaria-i-grado-relazione-finale-e-coordinata-modelli/ e
  https://www.orizzontescuola.it/funzioni-strumentali-al-piano-dellofferta-formativa-le-relazioni-di-fine-anno-scarica-modello/
- Regolamenti dei viaggi: https://www.iisgiorgiwoolf.edu.it/wp-content/uploads/2024/09/VADEMECUM-REGOLAMENTO-VIAGGI.pdf
- Patto formativo del CPIA 2026/27:
  https://www.orizzontescuola.it/cpia-2026-27-iscrizioni-entro-il-15-ottobre-e-patto-formativo-entro-il-25-novembre-nota/

## Da fare a chi chiude la prima scheda

L'indice corto in `docs/gaps.md`, la voce in `docs/decisions.md` e la riga in `docs/devlog.md` non sono state
scritte con queste schede, perché altri lavori erano aperti sugli stessi file: vanno aggiunte.
