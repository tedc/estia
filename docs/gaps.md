# Mancanze

Indice delle schede aperte: **una riga per scheda**, il dettaglio è in `docs/tasks/<ID>.md`.
**P0** blocca la fase corrente, **P1** la prossima, **P2** può aspettare.

## Livelli

| Livello   | Chi la fa                                                                  |
|-----------|----------------------------------------------------------------------------|
| facile    | un modello gratuito in OpenCode: schermate e documenti, i test bastano     |
| media     | un modello gratuito, poi `/rivedi` con un modello forte prima del commit   |
| difficile | un modello forte: database, RLS, accesso, permessi, regole di legge        |
| umano     | serve una decisione o un'azione dell'umano                                 |

## Come si usa

1. Con `/prendi-compito` (o a mano): la prima scheda libera del tuo livello, in ordine di priorità.
2. Scrivi nella riga «Chi» di questo indice **e** della scheda il tuo nome e la data; committa solo quello.
3. Apri solo `docs/tasks/<ID>.md` e i file che cita; segui File, Esempio, Controllo.
4. Finito («Fatto quando» vero, `pnpm check` verde): cancella il file della scheda, sposta la riga
   nella tabella «Chiuse» con la data, una riga in `docs/devlog.md`, committa.
5. Una scheda troppo grande si spezza in due file prima di cominciare.

## P0

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [INF-1](tasks/INF-1.md) | Repository remoto e prima esecuzione della CI | umano | — (serve l'umano: account e push) |
| [INF-2](tasks/INF-2.md) | Contatti per sicurezza e codice di condotta | umano | — (serve l'umano: l'indirizzo) |
| [INF-3](tasks/INF-3.md) | Nome del progetto | umano | — (serve l'umano: il nome) |

## P1

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [AUTH-1](tasks/AUTH-1.md) | Prova completa SPID/CIE con iam-proxy-italia | umano | — (serve l'umano: 5-7 GB di disco e una riga in `/etc/hosts` con `sudo`) |
| [AUTH-2](tasks/AUTH-2.md) | SPID/CIE collegato al profilo per codice fiscale | difficile | — |
| [AUTH-3](tasks/AUTH-3.md) | Pulsanti SPID e CIE con la grafica ufficiale | facile | — |
| [AUTH-4](tasks/AUTH-4.md) | Adesione SPID e federazione CIE | umano | — (serve l'umano) |
| [AUTH-5](tasks/AUTH-5.md) | Token di sessione nel corpo della risposta di login | difficile | — |
| [AUTH-6](tasks/AUTH-6.md) | Passaggio di consegne tra dirigenti | difficile | — |
| [CAL-1](tasks/CAL-1.md) | Giorni di lezione aggiuntivi | difficile | — |
| [CAL-2](tasks/CAL-2.md) | Lezioni e assenze rifiutate nei giorni di chiusura | media | — |
| [CAL-3](tasks/CAL-3.md) | Soglia delle proposte e `max_debt_subjects` dall'API | media | — |
| [CAL-4](tasks/CAL-4.md) | Soglie di rischio delle statistiche per scuola | difficile | — |
| [CAL-5](tasks/CAL-5.md) | Giorni di preavviso e studenti per accompagnatore dall'API | media | — |
| [CAL-6](tasks/CAL-6.md) | Scala dei voti dall'API | media | — |
| [CAL-7](tasks/CAL-7.md) | Metodi di accesso della scuola dall'API | difficile | — |
| [CAL-8](tasks/CAL-8.md) | Soglia della sufficienza per scuola nel cruscotto | difficile | — |
| [REG-1](tasks/REG-1.md) | Ora effettiva e autorizzazione obbligatorie per ritardi e uscite | media | — |
| [REG-2](tasks/REG-2.md) | Uscita anticipata collegata alla delega usata | difficile | — |
| [REG-3](tasks/REG-3.md) | Correzione tracciata degli argomenti di lezione | media | — |
| [REG-4](tasks/REG-4.md) | Sciopero e assemblea tolgono le ore da firmare | media | — |
| [REG-5](tasks/REG-5.md) | Gruppi e docente dell'attività alternativa alla religione | difficile | — |
| [REG-6](tasks/REG-6.md) | Verifiche: tipi che contano e verifiche per gruppo | media | — |
| [REG-7](tasks/REG-7.md) | Supplente che svolge la propria materia | media | — |
| [REG-8](tasks/REG-8.md) | Provvedimenti: Statuto vigente dopo la L. 150/2024 | difficile | — |
| [REG-9](tasks/REG-9.md) | Provvedimenti: organo di garanzia e ricorso | difficile | — |
| [REG-10](tasks/REG-10.md) | Provvedimenti: comunicazione alla famiglia ed effetto sulla frequenza | media | — |
| [REG-11](tasks/REG-11.md) | Ore obbligatorie: soglie per scuola dall'API | difficile | — |
| [REG-12](tasks/REG-12.md) | Orientamento extracurricolare nelle classi I e II | difficile | — |
| [REG-13](tasks/REG-13.md) | Monte minimo PCTO per tipo di istituto | difficile | — |
| [REG-14](tasks/REG-14.md) | Lista di evacuazione per plesso o per scuola | media | — |
| [REG-15](tasks/REG-15.md) | Segnale delle note sanitarie nella lista di evacuazione | difficile | — |
| [REG-16](tasks/REG-16.md) | Letture rifiutate di note sanitarie e piani registrate | difficile | — |
| [COM-1](tasks/COM-1.md) | Paginazione di `GET /me/communications` | media | — |
| [COM-2](tasks/COM-2.md) | Sciopero: servizi garantiti comunicati alle famiglie | media | — |
| [COM-3](tasks/COM-3.md) | Personale ATA assegnato a un plesso | difficile | — |
| [COM-4](tasks/COM-4.md) | Circolare di plesso letta in classe | difficile | — |
| [COM-5](tasks/COM-5.md) | Circolare: firma digitale del PDF e protocollo | difficile | — |
| [MEE-1](tasks/MEE-1.md) | Orari dei colloqui ricorrenti | media | — |
| [MEE-2](tasks/MEE-2.md) | Colloqui generali | media | — |
| [MEE-3](tasks/MEE-3.md) | Colloqui online e promemoria | media | — |
| [TT-1](tasks/TT-1.md) | Orari delle ore per plesso | difficile | — |
| [TT-2](tasks/TT-2.md) | Monte ore personalizzato per studente | media | — |
| [TT-3](tasks/TT-3.md) | Importazione dell'orario da un software d'orario | media | — |
| [SCR-1](tasks/SCR-1.md) | Ricalcolo delle proposte dopo l'apertura | media | — |
| [SCR-2](tasks/SCR-2.md) | Giudizi di religione e dell'attività alternativa | media | — |
| [SCR-3](tasks/SCR-3.md) | Tabellone pubblicato alle famiglie | media | — |
| [SCR-4](tasks/SCR-4.md) | PDF della pagella | media | — |
| [SCR-5](tasks/SCR-5.md) | Elaborato di cittadinanza per comportamento 6 | difficile | — |
| [REC-1](tasks/REC-1.md) | Prenotazione degli sportelli dagli studenti | media | — |
| [REC-2](tasks/REC-2.md) | Comunicazione formale di non avvalimento dei corsi di recupero | media | — |
| [FAM-1](tasks/FAM-1.md) | Consenso dello studente maggiorenne per area | media | — |
| [TRIP-1](tasks/TRIP-1.md) | Accompagnatore in più per studenti con disabilità | media | — |
| [TRIP-2](tasks/TRIP-2.md) | Ore svolte dagli accompagnatori | difficile | — |
| [SEG-1](tasks/SEG-1.md) | Copia di cattedre e orario al nuovo anno | media | — |
| [SEG-2](tasks/SEG-2.md) | Email di attivazione per i docenti importati senza password | difficile | — |
| [SEG-3](tasks/SEG-3.md) | Ritiro entro il 15 marzo | difficile | — |
| [SEG-4](tasks/SEG-4.md) | Codice fiscale dello studente aggiunto o corretto | difficile | — |
| [RUO-1](tasks/RUO-1.md) | Vista del referente PCTO | media | — |
| [RUO-2](tasks/RUO-2.md) | Elenco del solo personale | media | — |
| [RUO-3](tasks/RUO-3.md) | Chi assegna i ruoli del personale non di dirigenza | media | — |
| [PERS-1](tasks/PERS-1.md) | Sportello del personale: notifiche a richiedente e a chi decide | media | — |
| [PERS-2](tasks/PERS-2.md) | Sportello del personale: allegati alla domanda | media | — |
| [PERS-3](tasks/PERS-3.md) | Limiti del CCNL come parametri della scuola | difficile | — |
| [PERS-4](tasks/PERS-4.md) | Limiti per persona e saldo dei giorni residui | difficile | — |
| [PERS-5](tasks/PERS-5.md) | Delega del DS al vicario | media | — |
| [PERS-6](tasks/PERS-6.md) | Recupero dei permessi brevi entro due mesi | difficile | — |
| [PERS-7](tasks/PERS-7.md) | Ferie dei docenti nei periodi di lezione e visita fiscale | media | — |
| [DEL-1](tasks/DEL-1.md) | Votazione segreta | media | — |
| [DEL-2](tasks/DEL-2.md) | Presenze per punto all'ordine del giorno | media | — |
| [DEL-3](tasks/DEL-3.md) | Regole delle delibere come colonne della scuola | difficile | — |
| [DEL-4](tasks/DEL-4.md) | Delibera pubblicata all'albo | difficile | — |
| [PROT-1](tasks/PROT-1.md) | Registro giornaliero inviato in conservazione | media | — |
| [PROT-2](tasks/PROT-2.md) | Segnatura di protocollo | media | — |
| [PROT-3](tasks/PROT-3.md) | PEC in entrata e in uscita | media | — |
| [PROT-4](tasks/PROT-4.md) | Fascicoli | difficile | — |
| [PROT-5](tasks/PROT-5.md) | Registro di emergenza | media | — |
| [PROT-6](tasks/PROT-6.md) | Registrazioni riservate | difficile | — |
| [ALBO-1](tasks/ALBO-1.md) | Albo per i siti delle scuole (CORS o pagina pubblica) | media | — |
| [ALBO-2](tasks/ALBO-2.md) | Limiti di frequenza sulle rotte pubbliche | media | — |
| [ALBO-3](tasks/ALBO-3.md) | Referto di avvenuta pubblicazione | media | — |
| [ALBO-4](tasks/ALBO-4.md) | Pubblicare un documento già protocollato senza ricaricarlo | difficile | — |
| [ALBO-5](tasks/ALBO-5.md) | Scadenza dei dati di Amministrazione trasparente | media | — |
| [ALBO-6](tasks/ALBO-6.md) | Atti con dati oscurati in due versioni | difficile | — |
| [PLAN-1](tasks/PLAN-1.md) | Vocabolario delle misure comuni | media | — |
| [PLAN-2](tasks/PLAN-2.md) | Allegati e conservazione dei piani | difficile | — |
| [PLAN-3](tasks/PLAN-3.md) | Chi deve un piano prima di averne una versione | difficile | — |
| [PLAN-4](tasks/PLAN-4.md) | Notifica alla famiglia di una versione da firmare | media | — |
| [PLAN-5](tasks/PLAN-5.md) | Firma dello studente maggiorenne e dei componenti del GLO | media | — |
| [PLAN-6](tasks/PLAN-6.md) | Promemoria delle scadenze dei piani | media | — |
| [PAG-1](tasks/PAG-1.md) | Adesione a pagoPA | umano | — (serve l'umano) |
| [PAG-2](tasks/PAG-2.md) | Driver vero di `PaymentGateway` | media | — |
| [PAG-3](tasks/PAG-3.md) | Avviso stampabile con QR code e ricevuta | media | — |
| [PAG-4](tasks/PAG-4.md) | Esito del pagamento notificato dal partner | media | — |
| [PAG-5](tasks/PAG-5.md) | Riconciliazione periodica e posizioni orfane | media | — |
| [PAG-6](tasks/PAG-6.md) | Rimborso di un avviso pagato | media | — |
| [PAG-7](tasks/PAG-7.md) | Rate (acconto e saldo) e stato per uscita | media | — |
| [API-1](tasks/API-1.md) | Formato degli errori API uniforme | media | — |
| [API-2](tasks/API-2.md) | Logging strutturato con id della richiesta | media | — |
| [OPS-1](tasks/OPS-1.md) | Dockerfile di produzione per api e web | media | — |
| [PWA-1](tasks/PWA-1.md) | Icone PNG 192/512 per l'installazione | facile | — |
| [WEBT-1](tasks/WEBT-1.md) | Test end-to-end della webapp in CI | difficile | — |
| [WEBAPI-1](tasks/WEBAPI-1.md) | comunicazioni inviate da me | media | — |
| [WEBAPI-2](tasks/WEBAPI-2.md) | tutori di uno studente | media | — |
| [WEBAPI-3](tasks/WEBAPI-3.md) | collegare uno studente al suo account | media | — |
| [WEBAPI-4](tasks/WEBAPI-4.md) | argomenti delle lezioni per famiglie e studenti | media | — |
| [WEBAPI-5](tasks/WEBAPI-5.md) | nome della classe in `GET /me/students` o nella scheda | media | — |
| [WEBAPI-6](tasks/WEBAPI-6.md) | cruscotto della segreteria | media | — |
| [WEBAPI-7](tasks/WEBAPI-7.md) | medie per periodo e statistiche di classe | media | — |
| [WEBAPI-8](tasks/WEBAPI-8.md) | orario e agenda del docente su tutte le classi | media | — |
| [WEBAPI-9](tasks/WEBAPI-9.md) | maggiore età in `GET /me/students`, per mostrare allo studente se può giustifica | media | — |
| [WEBAPI-10](tasks/WEBAPI-10.md) | media della classe e materie sotto il 6 calcolate dall'API | media | — |
| [WEBAPI-11](tasks/WEBAPI-11.md) | componenti di un gruppo di classe | media | — |
| [WEBAPI-12](tasks/WEBAPI-12.md) | codice meccanografico della scuola per i collegamenti pubblici | media | — |
| [WEBAPI-13](tasks/WEBAPI-13.md) | verbale delle sedute diviso per punto all'ordine del giorno | media | — |
| [WEBAPI-14](tasks/WEBAPI-14.md) | studenti di cui sono tutor PFI | media | — |
| [WEBAPI-15](tasks/WEBAPI-15.md) | indirizzo e plesso di una classe già creata | media | — |
| [WEBAPI-16](tasks/WEBAPI-16.md) | pagelle di uno studente per la famiglia | media | — |
| [WEBAPI-17](tasks/WEBAPI-17.md) | moduli e consensi di uno studente per la segreteria | media | — |
| [WEBAPI-18](tasks/WEBAPI-18.md) | parametri della scuola in lettura | media | — |
| [SCR-W18](tasks/SCR-W18.md) | Pagelle | facile | — (bloccata da WEBAPI-16) |

## P2

| ID | Scheda | Livello | Chi |
|----|--------|---------|-----|
| [NOT-1](tasks/NOT-1.md) | Worker delle notifiche: lettura della coda | difficile | — |
| [NOT-2](tasks/NOT-2.md) | Worker: consegna email (SMTP in UE) | difficile | — |
| [NOT-3](tasks/NOT-3.md) | Worker: push (Web Push con VAPID) | facile | — |
| [NOT-4](tasks/NOT-4.md) | Worker: riepilogo giornaliero | difficile | — |
| [STO-1](tasks/STO-1.md) | Fornitore S3 in UE per gli allegati | difficile | — |
| [STO-2](tasks/STO-2.md) | Antivirus sugli allegati | media | — |
| [RES-1](tasks/RES-1.md) | Prenotazioni ricorrenti, approvazione e orario | media | — |
| [TXB-1](tasks/TXB-1.md) | Tetti di spesa dei libri per scuola | difficile | — |
| [CON-1](tasks/CON-1.md) | Moduli che richiedono entrambi i genitori | difficile | — |
| [STAT-1](tasks/STAT-1.md) | Valutazione d'impatto del rischio di dispersione | media | — |
| [MOB-1](tasks/MOB-1.md) | App Capacitor iOS/Android | media | — |
| [CLI-1](tasks/CLI-1.md) | Client TypeScript generato dall'OpenAPI | media | — |
| [PUB-1](tasks/PUB-1.md) | `publiccode.yml` completo e Developers Italia | media | — |
| [TS-1](tasks/TS-1.md) | TypeScript 7 | media | — |

## Chiuse

| Voce                                                                                                                                                                                              | Data       |
|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------|
| Monorepo, livelli, RLS, audit, health, PWA                                                                                                                                                        | 2026-10-17 |
| Modello dati completo del registro core con RLS, atti immutabili, validità dell'anno                                                                                                              | 2026-10-19 |
| Accesso con password, struttura SPID/CIE, metodi per ruolo, contesto scuola per richiesta                                                                                                         | 2026-10-19 |
| Endpoint del registro core e webapp per docenti e famiglie                                                                                                                                        | 2026-10-20 |
| API: cruscotto del docente, agenda e verifiche, comunicazioni con presa visione, colloqui, orario, scrutini e crediti, PEI/PDP                                                                    | 2026-10-20 |
| Firme con ruolo, supplenze autorizzate, compiti con data di consegna                                                                                                                              | 2026-10-20 |
| Ritardi e uscite con ora effettiva e autorizzazione; orario delle ore; minuti ricavati                                                                                                            | 2026-10-20 |
| Fuori classe ma presente; appello dell'ora                                                                                                                                                        | 2026-10-20 |
| Scelta sulla religione, esoneri, permessi permanenti                                                                                                                                              | 2026-10-20 |
| Annotazioni del registro di classe, comunicazioni lette in classe                                                                                                                                 | 2026-10-20 |
| Provvedimenti disciplinari con organo, tipo, date, note collegate, visibilità ristretta                                                                                                           | 2026-10-20 |
| Ore di Educazione civica e orientamento dalle lezioni; ore di PCTO per studente                                                                                                                   | 2026-10-20 |
| Lista di evacuazione; note sanitarie ristrette con lettura registrata                                                                                                                             | 2026-10-20 |
| Misure compensative e dispensative strutturate nel PEI/PDP, elenco per i docenti                                                                                                                  | 2026-10-20 |
| Calendario scolastico: festività, chiusure per scuola/plesso/classe, monte ore e cruscotto che ne tengono conto                                                                                   | 2026-10-21 |
| Esiti dello scrutinio finale, carenze, recupero e settembre, tabellone, pagella (dati), verbale, coordinatore per classe                                                                          | 2026-10-21 |
| Corsi di recupero, sportelli e potenziamento con iscrizioni, presenze ed esito, collegati alle carenze                                                                                            | 2026-10-21 |
| Più tutori, tutore escluso dal giudice, studenti maggiorenni, deleghe al ritiro                                                                                                                   | 2026-10-21 |
| Moduli e consensi con risposta, versione, scadenza, stato per classe, collegati alle comunicazioni                                                                                                | 2026-10-21 |
| Uscite didattiche e viaggi d'istruzione con partecipanti, accompagnatori, autorizzazioni, effetto su presenze e firme                                                                             | 2026-10-21 |
| Assenze del personale, ore scoperte, cruscotto delle supplenze con banca delle ore, supplenze nel cruscotto                                                                                       | 2026-10-21 |
| Messaggi tra docente e famiglia con presa visione, orari della scuola, segnalazione alla dirigenza                                                                                                | 2026-10-21 |
| Notifiche: outbox degli eventi e preferenze per utente e canale (consegna ancora da fare)                                                                                                         | 2026-10-21 |
| Allegati con storage locale e S3, tipo vero del file, permessi dell'atto collegato                                                                                                                | 2026-10-21 |
| Documenti del docente e del consiglio di classe in versioni con stato (piano di lavoro, programma svolto, relazione finale, 15 maggio)                                                            | 2026-10-21 |
| Organi collegiali: convocazioni, componenti con i rappresentanti, presenze, verbali approvati, registro degli eletti                                                                              | 2026-10-21 |
| Segreteria: storico delle iscrizioni, trasferimenti, ritiri, cambi di classe, passaggio al nuovo anno, importazioni ed esportazioni CSV                                                           | 2026-10-21 |
| Statistiche e allarmi: assenze rispetto al limite, rischio di dispersione, distribuzione dei voti, ore non firmate per docente                                                                    | 2026-10-21 |
| Prenotazione di aule e risorse con conflitti rifiutati dal database                                                                                                                               | 2026-10-21 |
| Libri di testo: adozioni e conferme con ISBN validato, decise dal collegio                                                                                                                        | 2026-10-21 |
| Certificazione delle competenze di fine biennio con modello configurabile                                                                                                                         | 2026-10-21 |
| Ruoli del personale (ATA, collaboratore del DS, referenti) con capacità per ruolo e `GET /me/permissions`                                                                                         | 2026-10-21 |
| Circolari numerate per anno con bozza, firma del DS, presa visione con scadenza, adesione allo sciopero e destinatari per plesso                                                                  | 2026-10-21 |
| PFI con tutor, GLO con verbale, approvazione e firma della famiglia di PEI/PDP/PFI, versione in vigore approvata, scadenze di legge parametriche con elenco per presidenza e referente inclusione | 2026-10-21 |
| Collegio dei docenti e consiglio d'istituto: delibere numerate con numero legale e votazione palese, collegate agli atti che autorizzano                                                          | 2026-10-21 |
| Protocollo informatico con titolario, impronta del documento, annullamento autorizzato e registro giornaliero                                                                                     | 2026-10-21 |
| Albo online con periodo di pubblicazione e archivio storico, Amministrazione trasparente a sezioni, pagine pubbliche senza accesso                                                                | 2026-10-21 |
| Sportello del personale: ferie, permessi, congedi, malattia e scioperi con protocollo automatico, decisione di DS o DSGA, assenze e banca delle ore generate                                      | 2026-10-21 |
| Pagamenti pagoPA: avvisi per studente, classe o partecipanti di un'uscita, interfaccia verso il partner con driver finto, pagamento simulato, annullamento e stato per classe                     | 2026-10-21 |
| Verifiche: limiti della scuola cambiati dall'API dalla presidenza, con la delibera (`POST /school/assessment-limits`)                                                                             | 2026-10-21 |
| Ruoli di dirigenza e DSGA assegnati solo dal dirigente                                                                                                                                            | 2026-10-21 |
| Interfaccia web completa: cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria, famiglie e studenti, ⌘K, evacuazione | 2026-10-21 |
| Test end-to-end della webapp con Playwright e axe (manca solo la CI) | 2026-10-21 |
| SCR-W1: gruppi di classe in segreteria (`/segreteria/gruppi`) | 2026-10-21 |
| SCR-W2: trasferimento o ritiro e percorso a scuola nella scheda della segreteria | 2026-10-21 |
| SCR-W3: annullare PCTO, provvedimenti e note sanitarie dalla scheda dello studente | 2026-10-21 |
| SCR-W4: annullare un compito assegnato e un fuori classe dal registro di classe | 2026-10-21 |
| SCR-W5: giustificazione accettata in deroga dal coordinatore | 2026-10-21 |
| SCR-W6: lista di evacuazione a un orario esatto | 2026-10-21 |
| SCR-W7: lezioni di un gruppo (religione, lingue) nel registro | 2026-10-21 |
| SCR-W8: circolari con bozza, firma del DS, numero, presa visione, adesioni e sollecito | 2026-10-21 |
| SCR-W9: protocollo con registrazione, impronta, ricerca, annullamento, titolario e registro giornaliero | 2026-10-21 |
| SCR-W10: albo online con pubblicazione, archivio, annullamento e pagina pubblica | 2026-10-21 |
| SCR-W11: Amministrazione trasparente con sezioni, contenuti sostituibili e data di aggiornamento | 2026-10-21 |
| SCR-W12: sportello del personale (domande, decisione, ore scoperte in supplenze) | 2026-10-21 |
| WEB-9: personale con ore scoperte, sportello e menu dalle capacità dei ruoli nuovi | 2026-10-21 |
| SCR-W13: pagamenti pagoPA con avvisi per classe, studente o uscita e stato per classe | 2026-10-21 |
| SCR-W14: organi collegiali con convocazione, presenze, verbale per punto e delibere | 2026-10-21 |
| SCR-W15: PFI dei tutorati con versioni, approvazione e firma della famiglia | 2026-10-21 |
| WEB-6: PEI, PDP e PFI con versioni, approvazione, firma della famiglia e misure per i docenti | 2026-10-21 |
| SCR-W16: documenti del docente in versioni, consegna e approvazione | 2026-10-21 |
| WEB-11: documenti, organi collegiali, verbali e delibere | 2026-10-21 |
| SCR-W17: messaggi tra famiglie e docenti con presa visione, segnalazione e orari | 2026-10-21 |
| SCR-W19: famiglia, persone autorizzate e consensi delle uscite nella scheda della segreteria | 2026-10-21 |
| SCR-W20: autorizzazioni e moduli dal telefono della famiglia | 2026-10-21 |
| WEB-8: uscite e viaggi con proposta, approvazione, autorizzazioni, accompagnatori e avvisi di pagamento | 2026-10-21 |
| WEB-1: cruscotto del docente (ore da firmare, giustificazioni, studenti a rischio) | 2026-10-21 |
| WEB-2: registro di classe completo | 2026-10-21 |
| WEB-3: agenda e verifiche con il limite, comunicazioni con presa visione, colloqui | 2026-10-21 |
| WEB-12: circolari, protocollo, albo e trasparenza con le pagine pubbliche | 2026-10-21 |
| WEB-4: orario, calendario scolastico e parametri della scuola | 2026-10-21 |
| WEB-5: esiti dello scrutinio finale, carenze, recupero e corsi (la pagella per la famiglia resta in SCR-W18) | 2026-10-21 |
| WEB-7: famiglie con deleghe, moduli, messaggi e notifiche; tutore escluso dalla segreteria | 2026-10-21 |
| WEB-10: segreteria con importazioni CSV e anteprima, esportazione, cambio di classe, passaggio d’anno con anteprima | 2026-10-21 |
| WEB-13: statistiche, prenotazioni, libri di testo e certificazione delle competenze | 2026-10-21 |
