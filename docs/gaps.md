# Mancanze

La lista da cui scegliere il lavoro. **P0** blocca la fase corrente, **P1** la prossima,
**P2** può aspettare. Chi prende una voce scrive il proprio nome (o quello dell'agente) e la data;
chi la chiude la sposta in fondo con la data.

## P0

| Voce                                                             | Dove                         | Chi |
|------------------------------------------------------------------|------------------------------|-----|
| Repository remoto (GitHub) e prima esecuzione della CI           | `.github/workflows/ci.yml`   |     |
| Contatto per le segnalazioni di sicurezza e per il codice di condotta | `SECURITY.md`, `CODE_OF_CONDUCT.md` |  |
| Nome del progetto (oggi «Registro», pacchetti `@registro/*`)     | ovunque                      |     |

## P1

| Voce                                                              | Dove                         | Chi |
|-------------------------------------------------------------------|------------------------------|-----|
| Prova completa SPID/CIE con iam-proxy-italia e validatore in docker | `docs/auth.md`             |     |
| Collegamento di SPID/CIE al profilo per codice fiscale (non solo email) | `apps/api/src/auth`      |     |
| Pulsanti SPID e CIE con la grafica ufficiale (oggi pulsanti testuali) | `apps/web`                 |     |
| Adesione SPID (AgID o aggregatore) e federazione CIE              | fuori dal codice             |     |
| Pagamenti pagoPA, collegamento vero: driver di `PaymentGateway` per un partner tecnologico o intermediario (adesione a PagoPA S.p.A. con il codice IPA della scuola, oppure PagoInRete del Ministero), dati dell'ente creditore nell'avviso, avviso stampabile con QR code e ricevuta | `apps/api/src/payment-gateway/payment-gateway.ts` | |
| Pagamenti pagoPA: esito del pagamento notificato dal partner (callback firmata) e riconciliazione periodica, oggi solo lettura su richiesta (`refresh`); posizioni orfane presso il partner se la transazione fallisce dopo l'apertura | `apps/api/src/payments/payments.service.ts` | |
| Codice fiscale dello studente: nessun endpoint per aggiungerlo o correggerlo dopo l'inserimento, e senza codice fiscale l'avviso pagoPA si rifiuta (`debtor_tax_code_missing`) | `apps/api/src/people/people.controller.ts` | |
| Pagamenti: rimborso di un avviso pagato, rate (acconto e saldo) come piano, stato per uscita o viaggio, interfaccia web per segreteria e famiglie | `apps/api/src/payments/payments.service.ts` | |
| La risposta di login contiene il token di sessione nel corpo: valutare se toglierlo per i browser | `apps/api/src/auth` | |
| Interfaccia per la segreteria (oggi la struttura si crea solo via API) | `apps/web`             |     |
| Modifica della scala dei voti e dei metodi di accesso della scuola dall'API | `apps/api`        |     |
| Test end-to-end della webapp in CI (Playwright)                   | `apps/web`                   |     |
| Correzione tracciata degli argomenti di lezione entro la giornata (da valutare con l'uso) | `docs/data-model.md` | |
| Formato degli errori API uniforme (filtro globale → `ApiErrorSchema`) | `apps/api`               |     |
| Logging strutturato con id della richiesta, senza dati personali  | `apps/api`                   |     |
| Dockerfile di produzione per api e web                            | `docker/`, `docs/deploy.md`  |     |
| Icone PNG 192/512 per l'installazione PWA (oggi solo SVG)         | `apps/web/public`            |     |
| Cruscotto (`GET /me/today`): soglia della sufficienza per scuola (oggi 6) | `apps/api/src/today` | |
| Interfaccia per il cruscotto del docente e per i moduli del 20/10 (verifiche, comunicazioni, colloqui, orario, scrutini, PEI/PDP) | `apps/web` | |
| Verifiche: modifica dei limiti dall'API, scelta dei tipi che contano, verifiche per gruppo (lingue, articolazioni) | `apps/api/src/agenda` | |
| Supplenze: supplente che svolge la propria materia; scadenza del recupero dei permessi brevi | `apps/api/src/substitutions` | |
| Presenze: `clockTime` e autorizzazione obbligatori per ritardi e uscite quando la webapp li invia | `apps/api/src/register` | |
| Religione: gruppi dell'attività alternativa e docente che la tiene; giudizio dell'attività alternativa | `apps/api/src/presence` | |
| Annotazioni: effetto di sciopero e assemblea sulle ore da firmare | `apps/api/src/class-events` | |
| Provvedimenti: verifica di tipi e limiti con lo Statuto vigente (L. 150/2024), organo di garanzia, comunicazione alla famiglia, effetto sulla frequenza | `apps/api/src/discipline` | |
| Ore obbligatorie: soglie per scuola dall'API, ore extracurricolari di orientamento (classi I e II), monte minimo PCTO per tipo di istituto (da verificare) | `apps/api/src/mandatory-hours` | |
| Ruoli del personale: vista del referente PCTO (ore PCTO di tutte le classi); elenco del solo personale per l'area del personale; chi assegna i ruoli del personale (oggi l'amministrazione del registro); etichette dei nuovi ruoli e menu dalle capacità nella webapp | `apps/api/src/me` | |
| Sicurezza: lista di evacuazione per plesso o scuola, segnale delle note sanitarie nella lista, traccia delle letture rifiutate | `apps/api/src/safety` | |
| Interfaccia per il registro di classe completo (ruoli delle firme, supplenze, compiti con consegna e le voci seguenti) | `apps/web` | |
| Comunicazioni: paginazione di `GET /me/communications` | `apps/api/src/communications` | |
| Circolari: comunicazione alle famiglie dei servizi garantiti in caso di sciopero (dalle adesioni); personale ATA assegnato a un plesso (oggi un plesso raggiunge solo docenti, famiglie e studenti delle sue classi); circolare di plesso letta in classe; firma digitale del PDF e collegamento al protocollo; interfaccia web | `apps/api/src/communications` | |
| Protocollo: invio del registro giornaliero al sistema di conservazione entro la giornata lavorativa successiva; segnatura (codice IPA e AOO della scuola, metadati delle Linee guida AgID); PEC in entrata e in uscita; fascicoli; registro di emergenza; registrazioni riservate (oggi tutta la segreteria legge ogni voce); interfaccia web | `apps/api/src/protocol` | |
| Albo e trasparenza: CORS o pagina pubblica nella webapp per i siti delle scuole; limiti di frequenza sulle rotte pubbliche; referto di avvenuta pubblicazione; pubblicazione di un documento già protocollato senza ricaricarlo; scadenza dei dati di Amministrazione trasparente (cinque anni) e archivio; atti riservati con dati oscurati in due versioni; interfaccia web | `apps/api/src/albo` | |
| Sportello del personale: notifiche al richiedente e a chi decide; allegati alla domanda (autocertificazioni, documenti per i permessi retribuiti); limiti come parametri della scuola e della persona (anzianità, orario settimanale, part-time) e saldo dei giorni residui; delega del DS al vicario; recupero dei permessi brevi entro due mesi; ferie dei docenti nei periodi di lezione (art. 13, c. 9); visita fiscale; interfaccia web | `apps/api/src/staff-requests` | |
| Colloqui: orari ricorrenti (ogni martedì 10-11 a blocchi), colloqui generali, collegamento online, promemoria | `apps/api/src/meetings` | |
| Orario: orari delle ore per plesso (oggi uno per scuola), monte ore personalizzato per studente, importazione da software d'orario | `apps/api/src/timetable` | |
| Scrutini: ricalcolo delle proposte dopo l'apertura, giudizi di religione e attività alternativa, pubblicazione del tabellone alle famiglie (solo ammesso/non ammesso), PDF della pagella, elaborato di cittadinanza per comportamento 6, modifica di soglia e `max_debt_subjects` dall'API | `apps/api/src/scrutiny` | |
| PEI e PDP: vocabolario delle misure comuni; traccia dei tentativi di accesso rifiutati, allegati, conservazione da concordare con il DPO | `apps/api/src/student-plans` | |
| Piani: chi deve un PEI o un PDP prima di averne una versione (certificazione L. 104/1992 o diagnosi DSA registrata, oggi lo dice solo una versione o il GLO); notifica alla famiglia di una versione da firmare (tipo di notifica nuovo); firma dello studente maggiorenne per PEI e PDP; firma dei componenti del GLO senza account; promemoria delle scadenze in arrivo; interfaccia web | `apps/api/src/student-plans` | |

## P2

| Voce                                                              | Dove                         | Chi |
|-------------------------------------------------------------------|------------------------------|-----|
| Fornitore S3-compatibile in UE per gli allegati (Garage, SeaweedFS o servizio gestito) e prova del driver `apps/api/src/storage/s3.ts` contro di esso; antivirus sugli allegati | `docs/decisions.md` |   |
| Worker delle notifiche: legge `notification_outbox` (pending), consegna email (SMTP in UE) e push (Web Push con VAPID), riepilogo giornaliero all'ora `schools.digest_time`, tentativi e `failed`; pg-boss o un ciclo semplice | nuova app worker (`apps/api/src/common/notify.ts` scrive la coda) |     |
| App Capacitor iOS/Android                                         | nuova app mobile             |     |
| Generazione di un client TypeScript dall'OpenAPI per terzi        | `packages/`                  |     |
| `publiccode.yml` completo e pubblicazione su Developers Italia    | `publiccode.yml`             |     |
| Passare a TypeScript 7 quando NestJS lo supporta                  | tutto                        |     |

## Chiuse

| Voce                                       | Data       |
|--------------------------------------------|------------|
| Monorepo, livelli, RLS, audit, health, PWA | 2026-10-17 |
| Modello dati completo del registro core con RLS, atti immutabili, validità dell'anno | 2026-10-19 |
| Accesso con password, struttura SPID/CIE, metodi per ruolo, contesto scuola per richiesta | 2026-10-19 |
| Endpoint del registro core e webapp per docenti e famiglie | 2026-10-20 |
| API: cruscotto del docente, agenda e verifiche, comunicazioni con presa visione, colloqui, orario, scrutini e crediti, PEI/PDP | 2026-10-20 |
| Firme con ruolo, supplenze autorizzate, compiti con data di consegna | 2026-10-20 |
| Ritardi e uscite con ora effettiva e autorizzazione; orario delle ore; minuti ricavati | 2026-10-20 |
| Fuori classe ma presente; appello dell'ora | 2026-10-20 |
| Scelta sulla religione, esoneri, permessi permanenti | 2026-10-20 |
| Annotazioni del registro di classe, comunicazioni lette in classe | 2026-10-20 |
| Provvedimenti disciplinari con organo, tipo, date, note collegate, visibilità ristretta | 2026-10-20 |
| Ore di Educazione civica e orientamento dalle lezioni; ore di PCTO per studente | 2026-10-20 |
| Lista di evacuazione; note sanitarie ristrette con lettura registrata | 2026-10-20 |
| Misure compensative e dispensative strutturate nel PEI/PDP, elenco per i docenti | 2026-10-20 |
| Calendario scolastico: festività, chiusure per scuola/plesso/classe, monte ore e cruscotto che ne tengono conto | 2026-10-21 |
| Esiti dello scrutinio finale, carenze, recupero e settembre, tabellone, pagella (dati), verbale, coordinatore per classe | 2026-10-21 |
| Corsi di recupero, sportelli e potenziamento con iscrizioni, presenze ed esito, collegati alle carenze | 2026-10-21 |
| Più tutori, tutore escluso dal giudice, studenti maggiorenni, deleghe al ritiro | 2026-10-21 |
| Moduli e consensi con risposta, versione, scadenza, stato per classe, collegati alle comunicazioni | 2026-10-21 |
| Uscite didattiche e viaggi d'istruzione con partecipanti, accompagnatori, autorizzazioni, effetto su presenze e firme | 2026-10-21 |
| Assenze del personale, ore scoperte, cruscotto delle supplenze con banca delle ore, supplenze nel cruscotto | 2026-10-21 |
| Messaggi tra docente e famiglia con presa visione, orari della scuola, segnalazione alla dirigenza | 2026-10-21 |
| Notifiche: outbox degli eventi e preferenze per utente e canale (consegna ancora da fare) | 2026-10-21 |
| Allegati con storage locale e S3, tipo vero del file, permessi dell'atto collegato | 2026-10-21 |
| Documenti del docente e del consiglio di classe in versioni con stato (piano di lavoro, programma svolto, relazione finale, 15 maggio) | 2026-10-21 |
| Organi collegiali: convocazioni, componenti con i rappresentanti, presenze, verbali approvati, registro degli eletti | 2026-10-21 |
| Segreteria: storico delle iscrizioni, trasferimenti, ritiri, cambi di classe, passaggio al nuovo anno, importazioni ed esportazioni CSV | 2026-10-21 |
| Statistiche e allarmi: assenze rispetto al limite, rischio di dispersione, distribuzione dei voti, ore non firmate per docente | 2026-10-21 |
| Prenotazione di aule e risorse con conflitti rifiutati dal database | 2026-10-21 |
| Libri di testo: adozioni e conferme con ISBN validato, decise dal collegio | 2026-10-21 |
| Certificazione delle competenze di fine biennio con modello configurabile | 2026-10-21 |
| Ruoli del personale (ATA, collaboratore del DS, referenti) con capacità per ruolo e `GET /me/permissions` | 2026-10-21 |
| Circolari numerate per anno con bozza, firma del DS, presa visione con scadenza, adesione allo sciopero e destinatari per plesso | 2026-10-21 |
| PFI con tutor, GLO con verbale, approvazione e firma della famiglia di PEI/PDP/PFI, versione in vigore approvata, scadenze di legge parametriche con elenco per presidenza e referente inclusione | 2026-10-21 |
| Collegio dei docenti e consiglio d'istituto: delibere numerate con numero legale e votazione palese, collegate agli atti che autorizzano | 2026-10-21 |
| Protocollo informatico con titolario, impronta del documento, annullamento autorizzato e registro giornaliero | 2026-10-21 |
| Albo online con periodo di pubblicazione e archivio storico, Amministrazione trasparente a sezioni, pagine pubbliche senza accesso | 2026-10-21 |
| Sportello del personale: ferie, permessi, congedi, malattia e scioperi con protocollo automatico, decisione di DS o DSGA, assenze e banca delle ore generate | 2026-10-21 |
| Pagamenti pagoPA: avvisi per studente, classe o partecipanti di un'uscita, interfaccia verso il partner con driver finto, pagamento simulato, annullamento e stato per classe | 2026-10-21 |
