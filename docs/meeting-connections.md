# Sedute online e resoconti di connessione

Guida operativa e tecnica per gli organi collegiali. Implementazione del 9/11/2026, migrazioni
0281-0283. API, modello dati e interfaccia presenti in `/organi` (convocazione) e
`/organi/sedute/[id]` (anteprima, importazione, confronto, annullamento e stampa).

## Che cosa attesta, e che cosa no

Il resoconto è un'evidenza di **connessione dichiarata dal file importato**, non l'appello.
Non verifica l'identità della persona dietro l'account, l'attenzione, la permanenza fisica davanti
al dispositivo o la partecipazione ai singoli punti. Non crea presenze o assenze, non modifica
numero legale, votazioni, firme o verbali e non sostituisce le regole delle sedute telematiche.
L'appello resta quello di HYB-7, nel registro o dal foglio firmato, secondo la scelta della scuola.

Il flusso è **manuale**: un organizzatore scarica il report dal fornitore, chi gestisce le
presenze lo prepara e lo importa nel registro. Non ci sono OAuth, chiamate alle API di Google o
Microsoft, sincronizzazione, credenziali dei fornitori o nuove variabili d'ambiente da impostare.
La scelta `provider` indica la provenienza dichiarata, non attiva un importatore nativo:
**non è garantita la compatibilità universale con gli export Meet o Teams**.

## Convocazione e permessi

- Alla convocazione (`POST /bodies/:id/meetings`) si può aggiungere `onlineUrl`, per esempio il
  collegamento Meet o Teams. Deve essere HTTPS, senza credenziali nell'URL, lungo al massimo
  2048 caratteri; il luogo della seduta resta obbligatorio. Non c'è una lista di domini ammessi.
- Il link è nei dettagli riservati della seduta, accessibili ai convocati e all'amministrazione
  autorizzata, non nelle pagine pubbliche. Aprirlo **non attesta presenza**. Oggi non si modifica
  dopo la convocazione: verificare il collegamento prima di convocare.
- Anteprima, importazione, dettaglio, annullamento e stampa del resoconto sono riservati a chi
  gestisce le presenze: presidente, segretario o amministrazione (`register.admin`), dopo il
  controllo di accesso alla seduta. Il coordinatore del consiglio di classe può agire come
  presidente secondo le regole già esistenti.
- Un convocato ordinario può aprire il link ma non leggere il resoconto, nemmeno nomi dei file o
  metadati: la lista risponde `canManage: false` e `reports: []`.
- Per un GLO restano i controlli della seduta sui dati particolari: all'amministrazione serve
  `students.special`; per un genitore convocato vale ancora il diritto di agire sul fascicolo.
  Essere convocati da soli non dà la gestione dei resoconti. Non diffondere file o stampe del GLO.

## Scaricare e preparare il file

1. **Prima della seduta**, l'organizzatore verifica con chi amministra Workspace o Microsoft 365
   che i report siano disponibili e attivati per quell'account e quella riunione. Dipende da
   licenze, policy e opzioni del fornitore; non basta avere il link della videochiamata.
2. **Google Meet:** dopo la riunione l'organizzatore riceve il report in Fogli Google. Aprire il
   foglio della seduta corretta e scaricare la sola tabella interessata come CSV. La guida Google
   descrive nome, email, inizio, fine e durata complessiva; in caso di più uscite e rientri non
   fornisce tutti i singoli intervalli. Non ricostruirli dalla durata o dagli estremi.
3. **Microsoft Teams:** da desktop o web aprire la chat della riunione conclusa, scheda
   **Attendance/Partecipazione**, e scaricare il CSV come organizzatore o co-organizzatore
   autorizzato. Nelle serie ricorrenti scegliere l'occorrenza giusta. Preferire il report finale
   a una lista scaricata durante la riunione. Policy e opzioni possono omettere partecipanti,
   identità, ingressi, uscite e durate; alcuni tipi di partecipazione non compaiono.
4. Conservare l'originale solo nel luogo autorizzato dalla scuola, con i suoi permessi e tempi.
   Lavorare su una copia per selezionare la tabella e normalizzare i dati; non caricare dati reali
   nel repository o in servizi di conversione non autorizzati.
5. Nella webapp scegliere un file `.csv` in **UTF-8**, con o senza BOM, oppure **UTF-16 LE/BE con
   BOM** riconosciuto. Il browser lo decodifica e invia il testo all'API in JSON; codifiche non
   valide e caratteri nulli sono rifiutati. Un file XLSX non è un CSV: non basta rinominarlo.
6. Scegliere una sola tabella omogenea, con un'intestazione e lo stesso numero di colonne per
   ogni riga. Il mapping può saltare un preambolo indicando l'intestazione, ma **non seleziona la
   fine della tabella**: tutti i record successivi non vuoti vengono letti. Per report Teams con
   riepilogo, sezioni successive o footer, esportare solo la tabella scelta senza questi elementi
   se il parser li rifiuta. Non unire riepilogo aggregato e intervalli della stessa persona.
7. Normalizzare gli orari solo conoscendone data e fuso effettivi; scegliere le colonne che
   esistono davvero. Se un dato non c'è, lasciarlo vuoto o non mappare la colonna. Non inventarlo.

## CSV e mapping

Il separatore è riconosciuto dall'intestazione scelta: **tabulazione, punto e virgola o virgola**.
Sono ammessi terminatori LF, CRLF e CR; celle tra doppi apici, delimitatori e ritorni a capo dentro
le celle; un doppio apice interno si scrive `""`. Virgolette non chiuse o malformate sono errori,
non dati da correggere automaticamente.

Limiti: **100000 caratteri di testo**, **2000 righe di dati non vuote**, **100 colonne**. Il limite
del testo non è un limite in byte del file: la webapp controlla prima della lettura un massimo di
**400 kB (400000 byte)** e dopo la decodifica i 100000 caratteri. Intestazione tra i record 1 e
100; nome del file 1–200 caratteri, email fino a 254 e nome del partecipante fino a 200.

| Campo del mapping | Significato |
|-------------------|-------------|
| `headerRow`       | record logico dell'intestazione, **da 1**; conta anche i record vuoti del preambolo, non i ritorni a capo dentro una cella tra apici |
| `emailColumn`     | colonna dell'email, **da 0** (prima colonna = 0); `null` se non disponibile |
| `nameColumn`      | colonna del nome visualizzato, da 0; descrittiva, **mai usata per abbinare** |
| `joinedColumn`    | primo ingresso dichiarato dalla tabella, da 0, o `null` |
| `leftColumn`      | ultima uscita dichiarata dalla tabella, da 0, o `null` |
| `durationColumn`  | durata numerica dichiarata dalla tabella, da 0, o `null` |
| `durationUnit`    | `seconds` o `minutes`, scelta esplicitamente per interpretare la durata |

Ogni colonna si associa a un solo campo. Serve almeno email o nome; una riga senza entrambi è
invalida. Un file con soli nomi si può importare ma non abbinare automaticamente ai convocati.
I titoli delle colonne non sono nomi riservati e non vengono tradotti in un mapping implicito.

- Ingresso e uscita, se presenti, devono essere date **ISO 8601 con fuso esplicito**, per esempio
  `2026-11-09T15:00:00+01:00` o `2026-11-09T14:00:00Z`. Vengono normalizzati in UTC. Date locali
  come `09/11/2026 15:00`, fusi mancanti, date impossibili e uscita prima dell'ingresso sono rifiutati.
  La frazione dei secondi ammette **al massimo 6 cifre**, conservate esattamente da PostgreSQL:
  precisioni superiori danno un errore esplicito, non vengono arrotondate.
- Durata: numero non negativo, punto come separatore decimale, unità `seconds` o `minutes`.
  Il risultato deve essere un intero di secondi: `4.1` minuti vale 246 secondi; `0.01` minuti
  non è accettato perché vale 0,6 secondi. Testi come `1h 20m` o `01:20:00` vanno convertiti
  consapevolmente sulla copia di lavoro. **La durata non è mai dedotta da uscita meno ingresso**:
  gli estremi possono comprendere disconnessioni e rientri.
- Un campo mancante diventa **`null`, non zero**. Zero si conserva solo se dichiarato nel file.
  Non si sommano le righe duplicate, né si stimano tempi o soglie di presenza.

### Esempio canonico del registro

Questo è un **nostro formato di esempio**, non un formato ufficiale Google o Microsoft.
Tutti i dati sono sintetici; la seconda riga illustra una durata non disponibile.

```csv
email;nome;ingresso;uscita;durata_secondi
docente@example.test;Docente di prova;2026-11-09T15:00:00+01:00;2026-11-09T16:00:00+01:00;3300
esperto@example.test;Esperto di prova;2026-11-09T15:10:00+01:00;2026-11-09T15:50:00+01:00;
```

Il mapping è `headerRow: 1`, `emailColumn: 0`, `nameColumn: 1`, `joinedColumn: 2`,
`leftColumn: 3`, `durationColumn: 4`, `durationUnit: "seconds"`. I 3300 secondi della prima riga
restano 3300, non diventano i 3600 secondi fra gli estremi.

## Importare e leggere il confronto

1. Aprire la seduta corretta e il pannello **Resoconti dei collegamenti**, scegliere **Importa un
   resoconto**, selezionare provider e file, impostare intestazione, colonne e unità.
2. Chiedere l'anteprima. Correggere gli errori di formato sulla copia di lavoro e ripetere: con
   errori o nessuna riga `canImport` è falso. Le righe senza abbinamento o duplicate non sono, da
   sole, errori di formato: restano evidenze da valutare. Cambiare file, provider o mapping
   invalida anteprima e conferma dell'occorrenza: richiedere una nuova anteprima prima di importare.
3. Verificare con l'organizzatore **data, ora e occorrenza**. Per importare occorre
   `confirmedMeeting: true`: un URL riutilizzato non identifica la singola seduta. Oggi il sistema
   non può sempre rilevare un file di un altro giorno, anche se ben formato.
4. Importare: l'API ricalcola parsing e abbinamenti, poi salva tutto o niente. Anteprima e import
   possono differire se nel frattempo cambiano gli account; rileggere il dettaglio salvato.
5. Confrontare con l'appello e chiarire gli scostamenti con presidente e segretario. Nessun pulsante
   importa automaticamente le presenze dall'evidenza. L'eventuale registrazione dell'appello è un
   atto separato con le regole e i blocchi già esistenti.
6. In caso di file o mapping sbagliato, annullare il resoconto con motivo e importarne uno nuovo.
   Non modificare quello salvato. Lo storico comprende gli annullati; il medesimo CSV, provider e
   mapping non si importa due volte come resoconto attivo della stessa seduta, nemmeno rinominando
   il file. Si può importare anche dopo l'approvazione del verbale, senza riaprirlo; non in una
   seduta annullata.
7. Scegliere un resoconto nello storico per rileggerlo o stamparlo. La stampa isolata del pannello
   include solo il resoconto selezionato, non il resto della pagina. È una copia del confronto al
   momento della lettura, non un report firmato dal fornitore né un nuovo verbale; non esiste una
   rotta PDF dedicata ai resoconti.

### Abbinamenti e stati

L'abbinamento usa esclusivamente l'**email esatta dell'account del registro**, tolti gli spazi
esterni e convertita in minuscolo (`trim` + `lowercase`), fra i convocati fissati per quella
seduta. Non usa somiglianza dei nomi, alias, equivalenze fra domini o rimozione di suffissi.
L'account del registro **non è necessariamente istituzionale né un'identità verificata**:
la scuola verifica che l'account corrisponda alla persona e che sia quello usato nella riunione.

| Stato                | Come leggerlo |
|----------------------|---------------|
| `matched`            | riscontrato: una sola riga abbinata al convocato; mostra i soli tempi dichiarati disponibili, non certifica la presenza |
| `not_found`          | non trovato: nessuna riga abbinata; **non significa assente o frode**: account diverso, ospite, accesso telefonico o omissione del report sono possibili |
| `multiple_records`   | più righe: stessa email in più righe, possibili rientri, più dispositivi o duplicati; tutte le righe restano, nessuna somma e tempi riepilogativi `null` |
| `ambiguous`          | ambiguo: all'importazione più convocati hanno la stessa email, nessuna scelta automatica; verificare le righe e gli account |
| `no_account`         | senza account: il convocato non ha un account/email disponibile per il confronto; non si tenta un abbinamento per nome |

Sulle singole righe `match` è `matched`, `unmatched` (email senza convocato corrispondente),
`missing_email` o `ambiguous`; `duplicate` segnala più righe con la stessa email. Una riga
`ambiguous` non ha `attendanceId`; l'ambiguità resta anche nel confronto per convocato.

Gli abbinamenti di `rows` e gli stati del confronto sono uno **snapshot immutabile
dell'importazione**. Il report salva `comparison_snapshot`, solo un array di
`{ attendanceId, connection }`: conserva anche `ambiguous`, `no_account` e i mancati riscontri.
La lettura non consulta le email correnti e non riabbina gli account; cambiare l'email non
riscrive l'evidenza né risolve retroattivamente le righe non abbinate. Solo
`comparison.present` e `comparison.source` seguono l'**appello attuale**, non quello all'import.
`present: null` significa non ancora registrato, non assente.

La 0283 aggiunge lo snapshot con default `[]`, senza ricostruirlo dalle email correnti per i
report precedenti. Gli eventuali import di sviluppo fatti prima della 0283 conservano le righe
ma hanno confronto vuoto: se serve il confronto, annullare e reimportare consapevolmente il file.

## API

Sessione del registro e header `X-School-Id` obbligatori; JSON, non upload multipart. Schemi
OpenAPI su `/docs`, tag `meeting-connections`; contratti in
`packages/contracts/src/meeting-connections.ts`. `:id` è un id di seduta `bmt_…`,
`:reportId` un resoconto `mcr_…`.

| Metodo e rotta                                             | Corpo o risposta |
|------------------------------------------------------------|------------------|
| `GET /body-meetings/:id/connection-reports`                  | `{ canManage, reports }`: storico, annullati compresi, dal più recente; a parità di data id decrescente |
| `POST /body-meetings/:id/connection-reports/preview`          | `{ provider, fileName, csv, mapping }`; 200 con `{ columns, errors: [{ row, message }], rows, comparison, canImport }`; non salva un resoconto |
| `POST /body-meetings/:id/connection-reports`                 | stesso corpo più `confirmedMeeting: true`; 201 `{ id }` dopo il nuovo controllo |
| `GET /body-meetings/:id/connection-reports/:reportId`         | `{ report, mapping, rows, comparison }`, anche per un resoconto annullato |
| `POST /body-meetings/:id/connection-reports/:reportId/cancel` | `{ reason }`, 3–500 caratteri dopo trim; 201 `{ id }`; annullamento una volta sola |

`provider`: `google_meet`, `microsoft_teams` o `other`. Esempio di corpo per l'anteprima con una
sola riga sintetica del formato sopra; per importare aggiungere `confirmedMeeting: true`:

```json
{
  "provider": "google_meet",
  "fileName": "seduta-di-prova.csv",
  "csv": "email;nome;ingresso;uscita;durata_secondi\ndocente@example.test;Docente di prova;2026-11-09T15:00:00+01:00;2026-11-09T16:00:00+01:00;3300\n",
  "mapping": {
    "headerRow": 1,
    "emailColumn": 0,
    "nameColumn": 1,
    "joinedColumn": 2,
    "leftColumn": 3,
    "durationColumn": 4,
    "durationUnit": "seconds"
  }
}
```

Il metadato `report` contiene id, provider, nome del file, SHA-256 del testo CSV ricevuto,
autore/data dell'importazione e `cancellation`. Le righe espongono numero del record, email,
nome, `firstJoinedAt`, `lastLeftAt`, `durationSeconds`, `attendanceId`, `match`, `duplicate`.
Gli errori del parser nell'anteprima sono nel corpo 200: controllare `canImport`, non solo lo
stato HTTP. Errori di richiesta e accesso usano `ApiErrorSchema` come in `docs/api.md`.

| HTTP | Codice                                                  | Significato |
|------|---------------------------------------------------------|-------------|
| 400  | `validation_failed`                                     | corpo, id, mapping o conferma non conformi agli schemi |
| 403  | `attachment_access_denied`                              | manca l'accesso alla seduta, anche prima del controllo di gestione |
| 403  | `body_role_required`                                    | lettore della seduta che non può gestirne le presenze |
| 404  | `body_meeting_not_found`, `connection_report_not_found`  | seduta inesistente o resoconto non appartenente a quella seduta/scuola |
| 409  | `connection_report_exists`                              | stesso CSV, provider e mapping già attivi nella seduta |
| 409  | `connection_report_cancelled`                           | annullamento già registrato |
| 422  | `meeting_cancelled`                                     | anteprima o importazione in una seduta annullata |
| 422  | `connection_report_invalid`                             | file vuoto, errori di parsing o valori non rappresentabili nel database: nessun import parziale |

## Dati conservati, provenienza e audit

Il testo CSV grezzo **non viene memorizzato**. Il registro conserva metadati, mapping, righe
normalizzate, abbinamenti e stati del confronto, incluse righe non abbinate o duplicate. `meeting_connection_reports`
(`mcr`) è solo in aggiunta salvo annullamento con autore, data e motivo;
`meeting_connection_entries` (`mce`) è solo in aggiunta. RLS e chiavi esterne vincolano scuola,
seduta, resoconto e presenza della stessa seduta. L'annullamento non cancella le righe.

SHA-256 lega l'importazione al **testo ricevuto dall'API, codificato in UTF-8**, non ai byte del
file originale (anche quando la webapp decodifica UTF-16). Non è una firma, una marca temporale
o una garanzia di autenticità del fornitore. Se il CSV è stato trasformato o ridotto a una tabella,
l'impronta è della copia importata, non necessariamente dell'originale scaricato. L'originale e
l'eventuale copia di lavoro vanno conservati dove autorizzato dalla scuola, se necessario:
questa funzione non è un sistema di conservazione a norma né rende immutabile una prova Google
o Microsoft. Il `fingerprint` interno comprende CSV, provider e mapping ed evita il doppio import
attivo; il nome del file non ne cambia l'identità.

Anteprima, importazione, lista, dettaglio e annullamento lasciano una riga in `audit_log`
(`body.connection_report_preview`, `body.connection_report_import`, `body.connection_reports_read`,
`body.connection_report_read`, `body.connection_report_cancel`), nella transazione della scuola.
Oltre all'autore e al metodo di accesso, i dettagli contengono solo id, provider, impronta e
conteggi pertinenti: **mai email, nomi, CSV grezzo, nome del file o URL della videochiamata**.
Le letture riuscite sono registrate anche per il GLO; non si promette qui il tracciamento di ogni
tentativo rifiutato.

## Prima dell'uso in una scuola

Con dirigente e DPO verificare regolamento delle sedute telematiche, finalità e base giuridica,
informativa, persone autorizzate, dati minimi da importare, gestione delle anomalie e tempi di
conservazione e scarto di originali, copie, righe normalizzate, audit e stampe. Non è ancora
implementata una politica dedicata di scarto dei resoconti. Verificare sul tenant vero licenze,
policy e disponibilità del report: non si assume una licenza specifica o un elenco completo.
Decisione in `docs/decisions.md`; integrazioni automatiche e alias/note sono follow-up in
`docs/tasks/FUP-77.md` e `docs/tasks/FUP-78.md`, non funzionalità disponibili.

## Integrazioni future

Per scelta dell'umano del 10/11 i connettori automatici restano un **TODO differito**, non un
blocco al flusso manuale. Il progetto open source non e riservato a una scuola ne a Meet/Teams:
Zoom, Cisco Webex e altri fornitori potranno avere connettori separati dopo la verifica delle
rispettive API. Nessuno di questi connettori e disponibile oggi; per un CSV di altro fornitore
si usa `provider: other`, preparando la tabella secondo i vincoli di questa guida, senza garanzia
di import nativo del suo tracciato.

Lo sviluppo puo usare risposte simulate delle API; per la verifica dal vivo e l'attivazione
servono invece ambienti e autorizzazioni espliciti. Ogni scuola configurera solo i collegamenti
che decide di usare. Il perimetro e i criteri di verifica sono in `docs/tasks/FUP-77.md`.

## Fonti ufficiali consultate il 9/11/2026

- [Google Meet: monitorare le partecipazioni](https://support.google.com/meet/answer/10090454?hl=it):
  report in Fogli Google, durata aggregata in caso di rientri, non tutti gli intervalli.
- [Microsoft Support: gestire i report di partecipazione](https://support.microsoft.com/en-us/office/manage-meeting-attendance-reports-in-microsoft-teams-ae7cf170-530c-47d3-84c1-3aedac74d310):
  download CSV, accesso dell'organizzatore/co-organizzatore, occorrenze e limiti noti.
- [Microsoft Learn: policy dei report](https://learn.microsoft.com/en-us/microsoftteams/teams-analytics-and-reports/meeting-attendance-report):
  disponibilità, inclusione/esclusione dei partecipanti e possibilità di omettere tempi e durate.
