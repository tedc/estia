# Diario di sviluppo

Una voce per sessione, la più recente in alto: cosa è entrato, numeri, cosa resta aperto.
Breve: i dettagli stanno nei commit e nei documenti.

## 2026-10-21: oltre il registro di classe (solo API)

- Calendario scolastico: festività nazionali calcolate, chiusure per scuola, plesso o classe,
  date di lezione dell'anno, giorni della settimana; monte ore dai giorni di lezione; il
  cruscotto non chiede firme nei giorni senza lezione. Test: 417 → 436.
- Esiti dello scrutinio finale (ammesso, non ammesso, giudizio sospeso, anno non valido) con le
  regole che rifiutano decisioni contraddittorie; carenze, prove di recupero, completamento di
  settembre con credito; tabellone; dati della pagella; verbale in versioni approvato; coordinatore
  per classe. Test: 436 → 453.
- Recupero e potenziamento: corsi e sportelli con iscrizioni (anche per una carenza), incontri con
  le presenze, esito per studente; candidati dalle carenze della materia. Test: 453 → 464.
- Famiglie e tutela: tutore escluso dal giudice (non vede e non compare), maggiore età calcolata
  dal dominio con giustificazione autonoma e visibilità dei genitori decisa dalla scuola, deleghe al
  ritiro. Test: 464 → 476.
- Moduli e consensi: testo versionato con scadenza, richieste per studente, risposta del genitore o
  dello studente maggiorenne, revoca, stato per classe; collegati alle comunicazioni. Test: 476 → 486.
- Uscite e viaggi d'istruzione: partecipanti dalle classi, accompagnatori con rapporto minimo,
  autorizzazioni come moduli, approvazione della presidenza; partecipanti fuori classe ma presenti
  nell'appello, ore della classe tolte dal cruscotto. Test: 486 → 496.
- Assenze del personale e ore scoperte: cruscotto della vicepresidenza con i docenti liberi in
  ordine (a disposizione, banca delle ore, carico del mese), scelta che crea la supplenza; supplenze
  da firmare nel cruscotto del docente. Test: 496 → 506.
- Messaggi tra docente e famiglia: conversazioni su uno studente, presa visione per lettore,
  finestra oraria della scuola, nessun messaggio tra famiglie, segnalazione alla presidenza.
  Test: 506 → 513.
- Notifiche: outbox nella stessa transazione degli atti (voti, presenze, note, comunicazioni,
  colloqui, moduli, messaggi), preferenze per tipo e canale, riepilogo giornaliero; la consegna la
  farà un worker. Test: 513 → 521.
- Allegati: storage astratto (cartella locale, S3 firmato SigV4), tipo letto dal contenuto,
  limiti di dimensione, nessun percorso dal client, permessi dell'atto collegato, download
  registrati. Test: 521 → 532.
- Documenti del docente: piano di lavoro, programma svolto generato dalle lezioni firmate,
  relazione finale, documento del 15 maggio; versioni con bozza, consegna, restituzione,
  approvazione. Test: 532 → 543.
- Organi collegiali: consigli di classe (componenti di diritto e rappresentanti eletti), collegio,
  dipartimenti, consiglio d'istituto; convocazioni con preavviso e ordine del giorno, presenze,
  verbale in versioni approvato; registro degli eletti dai risultati. Test: 543 → 555.
- Segreteria: fine delle iscrizioni con motivo, cambio di classe con storico, passaggio al nuovo
  anno dagli esiti con anteprima, importazioni CSV di studenti, tutori e docenti con le righe errate,
  esportazione CSV. Test: 555 → 568.
- Statistiche: assenze rispetto al limite per classe e studente, rischio di dispersione da
  assenze, voti in calo, note e insufficienze, distribuzione dei voti, riepilogo della scuola, ore non
  firmate per docente; solo atti del registro. Test: 568 → 574.
- Prenotazione di aule e risorse con le sovrapposizioni rifiutate dal database (exclusion
  constraint), anche tra richieste contemporanee. Test: 574 → 580.
- Libri di testo: adozioni e conferme per classe e materia, ISBN controllato dal dominio,
  decisione del collegio registrata una volta, elenco per le famiglie con il costo. Test: 580 → 587.
- Certificazione delle competenze di fine biennio con il modello come dato (default dal DM
  9/2010, da verificare), livelli per asse decisi dal consiglio e rilascio del dirigente.
  Test: 587 → 592.
- Ruoli del personale (collaboratore del DS, DSGA, assistenti amministrativi delle due aree,
  assistente tecnico, collaboratore scolastico, animatore digitale, referenti) e capacità per
  ruolo nel dominio, da cui derivano gli insiemi di ruoli dell'API; `GET /me/permissions`;
  referente di Educazione civica sul monte ore di ogni classe. Restano le viste dei referenti
  PCTO e inclusione. Test: 592 → 607.
- Circolari sulle comunicazioni: bozza della segreteria o del DSGA, firma e pubblicazione del DS
  con numero progressivo per anno senza buchi (lock per anno + indice unico, provato con firme
  simultanee), destinatari anche per plesso, presa visione con scadenza ed elenco dei mancanti,
  sollecito, adesione (sciopero: aderisco / non aderisco / non ho ancora deciso) con riepilogo.
  Restano la comunicazione dello sciopero alle famiglie e il personale ATA per plesso. Test: 607 → 626.
- Ciclo dei piani: PFI per gli indirizzi professionali (`courses.vocational`) con le sezioni del
  DM 92/2018 e il tutor nominato dalla presidenza; GLO come organo collegiale dello studente
  (componenti di diritto, verbale, letture registrate); approvazione di una versione (GLO per il PEI,
  consiglio di classe per PDP e PFI) e annullamento; presa visione o firma della famiglia, una
  volta; versione in vigore = ultima approvata, con compatibilità; scadenze di legge come parametri
  della scuola ed elenco per presidenza e referente inclusione. Restano chi deve un piano senza
  averne ancora una versione, le notifiche alla famiglia e l'interfaccia. Test: 626 → 649.
- Delibere degli organi collegiali: numero legale dalle presenze (metà più uno, regola per tipo di
  organo), votazione palese con esito calcolato dal dominio e parità decisa dal voto del presidente,
  numero progressivo per organo senza buchi (lock + indice unico), annullamento con motivo, registro
  e lettura con gli atti collegati; collegamento delibera → atto per adozioni dei libri (delibera
  approvata del collegio), giustificazioni e permessi in deroga, limiti delle verifiche cambiati
  dalla presidenza (`POST /school/assessment-limits`); verbale bozza con le delibere. Restano la
  votazione segreta, le presenze per punto, le regole come colonne della scuola e la pubblicazione
  all'albo. Test: 649 → 664.
- Protocollo informatico: registro in entrata, in uscita e interno con numero per anno solare e per scuola senza buchi anche in concorrenza (lock + indice unico + trigger), data e ora, mittente o destinatario, oggetto, classificazione sul titolario della scuola (predefinito nel dominio, da verificare), impronta SHA-256 dichiarata o presa da un allegato, allegato `protocol_entry` solo con l'impronta registrata, annullamento con motivo e autorizzazione (capacità `protocol.cancel`) che tiene il numero, registro giornaliero in JSON e CSV con la sua impronta, collegamento alle circolari; `registerProtocolEntry` riusabile per le domande del personale. Restano conservazione, segnatura, PEC, fascicoli e interfaccia. Test: 664 → 680.
- Albo online e Amministrazione trasparente: atti numerati per anno senza buchi (lock + indice unico + trigger), periodo di pubblicazione con giorni per tipo (15 predefiniti, da verificare), stato in pubblicazione / archivio storico calcolato dalle date, collegamento a protocollo, delibera o circolare, documento con impronta dichiarata e mai ritirato, annullamento con motivo visibile sull'albo (capacità `albo.cancel`); sezioni di Amministrazione trasparente ad albero con predefinito per le scuole (da verificare) e contenuti con testo, link e allegati che si sostituiscono; pagine pubbliche senza accesso per codice meccanografico (funzione SECURITY DEFINER ristretta, poi RLS), senza nomi di chi pubblica, file scaricabili solo durante la pubblicazione. Restano interfaccia web, CORS per i siti delle scuole, limiti di frequenza sulle rotte pubbliche, attestazione di pubblicazione (referto) e conservazione. Test: 680 → 698.
- Sportello del personale: domande di ferie, permessi (retribuiti, per motivi personali, brevi, L. 104, sindacali) e congedi, avvisi di malattia con il solo numero del certificato, adesioni agli scioperi collegate alla circolare; protocollo automatico in entrata alla presentazione e in uscita alla decisione (classe «VII.4 Assenze», creata dal titolario predefinito se la scuola non ne ha uno); decide una volta il DS per i docenti e il DSGA, il DSGA per gli ATA; ritiro prima della decisione; l'approvazione crea l'assenza del personale (ore scoperte nel cruscotto) e per un permesso breve i minuti dovuti nella banca delle ore; malattia e sciopero senza approvazione; limiti del CCNL come parametri (da verificare); tipo e dettagli fuori da `audit_log`. Restano interfaccia web, notifiche al richiedente e a chi decide, allegati (certificati, autocertificazioni), parametri per scuola e per persona, delega del DS al vicario, saldo dei giorni residui. Test: 698 → 714.
- Pagamenti pagoPA: avvisi per contributi, viaggi e uscite (collegamento facoltativo a `field_trips`), uno per studente anche per un'intera classe o per i partecipanti di un'uscita in un colpo, con debitore lo studente per codice fiscale (senza, `debtor_tax_code_missing` e nessun avviso), causale, importo in centesimi e scadenza; interfaccia `PaymentGateway` verso il partner tecnologico (aprire la posizione con IUV e codice avviso, annullarla, leggerne lo stato) con il solo driver finto (`PAYMENTS_DRIVER=fake`, IUV che iniziano per 99, pagamento simulato da `POST /payment-notices/:id/simulate-payment`, 404 con un altro driver; un valore diverso da `fake` fa fallire l'avvio); stato calcolato, annullamento con motivo anche presso il partner, notifica `payment` alla famiglia, stato per classe; capacità `payments.manage` (DS, DSGA, segreteria, ufficio alunni). Aperti: collegamento vero, esito notificato dal partner, correzione del codice fiscale dello studente. Test: 714 → 735.
- Correzione: solo il dirigente nomina vicepreside, collaboratori e DSGA; nessuno nomina il
  dirigente dall'API. `.env.example` senza blocchi ripetuti e con `PAYMENTS_DRIVER`. Test: 735 → 737.
## 2026-10-21: interfaccia web completa

- Nuovo aspetto dal mockup approvato: bianco e grafite, un blu per le azioni, colore solo con un
  significato, IBM Plex Sans e Serif, tema scuro; barra laterale diversa per docente, segreteria,
  famiglia e studente; palette ⌘K con comandi veloci («Neri assente», «Verdi 7 orale»).
- Docente: cruscotto con la giornata sulla linea del tempo e la linea «adesso», da sistemare
  (ore da firmare, supplenze, giustificazioni, studenti a rischio), salute delle classi.
- Registro di classe in otto schede: giornata con firma nella riga e Invio, appello dell'ora
  (presente, assente, entrata e uscita con ora e chi autorizza, permessi, fuori classe, voto nella
  cella), voti come foglio di calcolo, agenda con i limiti del collegio, note e provvedimenti, ore
  obbligatorie e PCTO, studenti, orario, scrutinio; lista di evacuazione stampabile.
- Comunicazioni con presa visione e chi manca, colloqui, orario, scrutini, PEI e PDP in versioni.
- Segreteria: cosa manca perché il registro funzioni, studenti e iscrizioni, genitori collegati
  per email SPID/CIE, personale, classi e cattedre, campanelle, anno e periodi, supplenze.
- Famiglia e studente, prima il telefono: da firmare, lezioni di oggi, voti, assenze con
  giustificazione, agenda, orario, colloqui, PEI e PDP.
- Rotte e menu pronti per i moduli che il backend sta scrivendo (circolari, protocollo, albo,
  trasparenza, personale, pagamenti, organi collegiali, PFI, documenti, messaggi, pagelle).
- Test: 6 unitari della web, 11 end-to-end Playwright con axe (WCAG 2.1 AA, tema chiaro e scuro) anche a 390 px;
  `demo:school` crea una scuola piena di dati inventati, con SPID simulato per genitore e studente.
- Aperto: mancanze dell'API trovate dalla web e schermate da fare in `docs/gaps.md`; e2e in CI.

## 2026-10-20: registro di classe completo (solo API)

- Firme con ruolo (curricolare, ITP, sostegno, religione, supplente) e supplenze autorizzate da
  dirigente o vicepreside; compiti con data di consegna, elencati in agenda per consegna.
- Ritardi e uscite con ora effettiva e chi autorizza; orario delle ore (`slot_times`); minuti e ora
  ricavati dall'orario della classe.
- Fuori classe ma presente (PCTO, orientamento, sportello…); appello dell'ora calcolato.
- Scelta sulla religione per anno, esoneri, permessi permanenti che precompilano l'appello e non
  si giustificano.
- Annotazioni di classe (assemblea, sciopero, uscita, prova di evacuazione, comunicazione letta in
  classe collegata alla circolare).
- Provvedimenti disciplinari con organo, tipo, date, note collegate, visibilità ristretta.
- Ore di Educazione civica e orientamento dalle lezioni marcate, per classe e per docente; ore di
  PCTO per studente.
- Lista di evacuazione di un'aula in un momento; note sanitarie ristrette con ogni lettura in
  `audit_log`; misure compensative e dispensative strutturate nel PEI/PDP.
- Migrazioni 0021–0037, 13 tabelle nuove, tutte con RLS e chiavi esterne con la scuola. Un test
  del database ha trovato una `CHECK` che lasciava passare `NULL` (ore delle annotazioni),
  corretta prima del commit. Nessuna modifica a `apps/web`.
- Numeri: 417 test (235 dominio, 49 db, 133 api); erano 286.
- Da verificare (`docs/decisions.md`): opzioni per chi non si avvale dell'IRC, Statuto degli
  studenti dopo la L. 150/2024, soglie dell'orientamento per anno di corso, monte PCTO.
- Aperto: interfaccia web di tutto questo e le voci nuove in `docs/gaps.md`.

## 2026-10-20: sette moduli oltre il registro core (solo API)

- Cruscotto `GET /me/today`: ore da firmare (dall'orario, se c'è), giustificazioni da accettare,
  studenti a rischio per frequenza o media sotto il 6.
- Agenda e verifiche con limite al giorno e alla settimana della scuola, controllo prima del
  salvataggio (`POST assessments/check`) e lo stesso controllo imposto al salvataggio.
- Comunicazioni con destinatari risolti alla pubblicazione e presa visione unica per persona.
- Colloqui: orari con capienza, prenotazioni dei genitori, niente doppie prenotazioni.
- Orario settimanale con storia; il monte ore annuale per la validità viene dall'orario.
- Scrutini: proposte dalla media del periodo, comportamento, credito dall'Allegato A del
  D.Lgs. 62/2017, chiusura che congela.
- PEI e PDP in versioni, accesso ristretto, ogni lettura in `audit_log`.
- Migrazioni 0009–0020 (6 coppie schema + RLS), 10 tabelle nuove, tutte con RLS e chiavi
  esterne con la scuola. Nessuna modifica a `apps/web` (riprogettata in parallelo).
- Numeri: 286 test (161 dominio, 37 db, 88 api di cui 71 end-to-end); erano 135.
- Aperto: interfaccia web dei moduli, e le voci nuove in `docs/gaps.md`.

## 2026-10-20: endpoint del registro, webapp, preparazione SPID locale

- API: struttura, persone, lezioni con firme, voti con la scala della scuola, presenze,
  giustificazioni con deroga nello stesso atto, note, scheda studente filtrata per chi guarda;
  errori unici con codici stabili; audit di ogni scrittura nella stessa transazione.
- Webapp: accesso, scelta della scuola, pannello per ruolo, registro di classe del giorno, scheda
  studente con giustificazioni. Provata in un browser vero (Playwright): firma, voto «6+»,
  assenza conteggiata 1 h su 264 h consentite; nessun errore in console.
- Migrazioni: scala dei voti per scuola, monte ore per classe, deroga decisa all'accettazione.
- SPID locale: iam-proxy-italia studiato e configurato con un override
  (`docker/iam-proxy/docker-compose.override.yml`), **non avviato**: 5-7 GB di immagini con 12 GB
  liberi e `/etc/hosts` da modificare con `sudo`; decisione dell'umano.
- Incidente: un commit (`746d924`) è entrato senza `pnpm check` perché un `sed` fallito ha
  interrotto la catena prima del controllo; recuperato in `b8e9b36`. Lezione: mai mettere il
  commit dopo un `;` in una catena di controlli.
- Numeri: 120 test (55 dominio, 27 db, 38 api con due scenari end-to-end).

## 2026-10-19: accesso con password, SPID e CIE

- Better Auth 1.7 nell'API su Fastify, connessione separata `registro_auth`; tabelle `auth_*`;
  `users` con codice fiscale. Iscrizione libera disattivata.
- Metodi ammessi per ruolo (`packages/domain/src/sign-in.ts`): genitori e studenti solo SPID/CIE.
  Metodo salvato nella sessione, ruoli effettivi controllati a ogni richiesta.
- `SchoolContextGuard` + `X-School-Id`; `/me` (scuole e ruoli via `registro_memberships_of`),
  `/me/school`.
- SPID e CIE come provider OIDC verso iam-proxy-italia: configurati, **mai eseguiti** (manca il
  proxy in sviluppo).
- Problemi risolti: due copie di drizzle-orm (allineato `kysely`); versione di Fastify diversa
  da quella di Nest; valori vuoti nel `.env` letti come stringhe vuote.
- Numeri: 102 test (55 dominio, 27 db, 20 api di cui 8 end-to-end con login vero). Provato anche
  dal vivo con `seed:dev`.

## 2026-10-19: modello dati completo del registro core

- 20 tabelle (`packages/db/drizzle/0002_core_model.sql`): struttura, persone, registro; 8 enum
  dal vocabolario di `packages/domain/src/vocabulary.ts`.
- RLS su tutte con una funzione unica, chiavi esterne composte con la scuola, atti immutabili
  con annullamento unico (permessi sulle colonne + trigger), giustificazioni accettate una volta.
- `domain`: validità dell'anno (¾ del monte ore, deroghe escluse).
- Test: il database di test si ricostruisce a ogni esecuzione; controlli generali che falliscono
  se una tabella nasce senza RLS (provato con una tabella vera senza RLS).
- Bug trovato dai test: una `CHECK` con `NULL` lasciava passare un ritardo senza minuti;
  corretto con `0004_fix_attendance_minutes_check.sql`.
- Numeri: 58 test (34 dominio, 22 db su Postgres vero, 2 api).
- Aperto: login (Better Auth) e ricerca dell'utente prima del contesto scuola; endpoint.

## 2026-10-17: fondamenta

- Monorepo pnpm + Turborepo: `domain`, `contracts`, `db`, `api` (NestJS 12/Fastify), `web` (Next 16 PWA).
- `domain`: id con prefisso (Crockford base32), lettura dei voti italiani («6+», «6½», «5/6») con
  valore di «+»/«-» configurabile per scuola, media ponderata.
- `db`: Drizzle, migrazioni SQL, due ruoli, RLS su `schools` e `audit_log` (solo in aggiunta),
  `withTenant()`, `assertTestDatabase()`.
- `api`: `/health` con controllo del database, OpenAPI 3.0 su `/docs`, configurazione validata.
- `web`: pagina di stato che legge l'API con lo schema condiviso, manifest PWA.
- Controlli: `pnpm layers` (dimostrato su violazioni vere), `pnpm docs:check`.
- Numeri: 40 test (26 dominio, 12 db di cui 4 RLS su Postgres vero, 2 api), build e lint verdi.
- Aperto: vedi `docs/gaps.md` › P0 (modello dati, remoto + CI, contatti, nome).
- 2026-10-21 — fix(db): l'aggiornamento di un database esistente falliva (55P04: valore di enum aggiunto e usato nella stessa transazione di drizzle). Nuovo `runMigrations()` (`packages/db/src/migrator.ts`): una transazione per migrazione, `ADD VALUE` prima e idempotente, stessa tabella di drizzle; test di aggiornamento da 0037. `db:migrate` legge `.env`. Unita la webapp in `main`.
- 2026-10-21 — docs: tutto disponibile per OpenCode. Mockup copiato in `docs/design/mockup/` (22 file, README con l'elenco); `opencode.json` carica `memory/current-task.md`; AGENTS.md § 8 «Tutto deve restare usabile da OpenCode»; `nuova-schermata` e gaps puntano al mockup.
- 2026-10-21 — docs: `docs/gaps.md` diventa un indice corto (159 schede, ~245 righe) con un file per scheda in `docs/tasks/` e un livello (36 facili, 74 medie, 43 difficili, 6 umano; assegnato con una regola sui file e le parole chiave, da correggere a mano se serve). Nuovo comando `/rivedi`; `/prendi-compito` sceglie per livello.
- 2026-10-21 — feat(web): SCR-W1 gruppi di classe in `/segreteria/gruppi` (creazione e aggiunta di studenti per classe), e2e in `apps/web/e2e/office.e2e.ts`. Aperta WEBAPI-11 (componenti di un gruppo).
- 2026-10-21 — feat(web): SCR-W2 «Trasferimento o ritiro» e «Percorso a scuola» in `/segreteria/studenti/[id]`; il cambio di classe usa `POST /enrollments/:id/class-change`; e2e in `office.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W3 «Annulla» con motivo su attività di PCTO (chi l’ha registrata o la segreteria), provvedimenti e note sanitarie in `/studenti/[id]`; e2e in `office.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W4 «Annulla» con motivo sui compiti assegnati (riga dell’ora) e sul fuori classe (appello); e2e in `apps/web/e2e/register.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W5 in `/oggi` il coordinatore e la presidenza accettano ogni giustificazione con «Rientra nelle deroghe» (`countsAsDerogation`); e2e in `register.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W6 campo «Alle» nella lista di evacuazione (`?date=…&time=HH:MM`), accanto alla scelta dell’ora; e2e in `register.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W7 il docente di una cattedra di gruppo firma con `studyGroupId` e vede «Solo <gruppo>»; la cattedra si assegna a un gruppo in «Classi e cattedre»; la scuola di prova ha un gruppo di religione con Galli in 7ª ora; e2e in `register.e2e.ts` (18 e2e verdi).
- 2026-10-21 — feat(web): SCR-W8 `/segreteria/circolari` (bozza con destinatari, scadenze e adesione; firma e pubblicazione del DS con l’iter; pubblicate con chi manca, sollecito e adesioni); in `/comunicazioni/[id]` numero e dichiarazione di adesione; destinatari in `apps/web/src/components/audience.tsx` (anche per plesso); la sessione legge `GET /me/permissions` e i menu seguono le capacità (`can.has`). E2e in `apps/web/e2e/admin.e2e.ts`. Il protocollo automatico della circolare resta COM-5.
- 2026-10-21 — feat(web): SCR-W9 `/segreteria/protocollo` (registrazione con impronta SHA-256 calcolata nel browser e file allegato, ricerca, annullamento con autorizzazione, titolario, CSV del registro giornaliero); `download()` e `sha256Of()` in `apps/web/src/lib/api.ts`, `call(…, { file })` per gli allegati. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W10 `/segreteria/albo` (pubblicazione con periodo, protocollo e documento, viste in pubblicazione/programmati/archivio, annullamento) e pagina pubblica senza accesso `/scuole/[codice]/albo`; allegati in `apps/web/src/components/attachments.ts`. Aperta WEBAPI-12 (codice meccanografico per i collegamenti). E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W11 `/segreteria/trasparenza` (sezioni di legge, contenuti con testo, collegamento e file, sostituzione e ritiro, data dell’ultimo aggiornamento) e pagina pubblica `/scuole/[codice]/trasparenza`. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W12 `/personale` (domande del personale protocollate, ritiro) e `/segreteria/personale` (decisione del DS o del DSGA, collegamento alle ore scoperte); in `/segreteria/supplenze` le «Ore scoperte» da `GET /cover/dashboard` con i candidati e `POST /cover/assign`. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-9 chiusa: etichette dei ruoli nuovi, menu dalle capacità di `GET /me/permissions` (Amministrazione per capacità, gruppo «Personale» per tutto il personale, ATA atterra su `/personale`).
- 2026-10-21 — feat(web): SCR-W13 `/segreteria/pagamenti` (avvisi per classe, studente o partecipanti di un’uscita, stato e importi per classe, aggiorna, annulla, pagamento simulato solo in sviluppo) e `/famiglia/[sid]/pagamenti` per il genitore; la scuola di prova dà codici fiscali inventati a tutti gli studenti. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W14 `/organi` (organi dell’anno, prossime sedute, convocazione con ordine del giorno) e `/organi/sedute/[id]` (presenze, verbale scritto punto per punto in versioni, delibera con votazione palese, approvazione del verbale); `apps/web/src/lib/minutes.ts` con test. Aperta WEBAPI-13. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W15 `/pfi` (tutorati del docente, nomina del tutor per la presidenza) con `PlanView` esteso al PFI, all’approvazione (GLO o consiglio) e alla firma o presa visione della famiglia (anche in `/famiglia/[sid]/piano`); indirizzo professionale in «Classi e cattedre»; la scuola di prova ha un indirizzo professionale. Aperte WEBAPI-14 e WEBAPI-15. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-6 chiusa con SCR-W15 (approvazione e firma in `apps/web/src/components/plan-view.tsx`).
- 2026-10-21 — feat(web): SCR-W16 `/documenti` (per cattedra piano di lavoro, programma svolto dagli argomenti firmati, relazione finale; documento del 15 maggio per le quinte; versioni, consegna, approvazione o restituzione); `CancelDialog` accetta testo del pulsante ed etichetta. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-11 chiusa con SCR-W14 e SCR-W16.
- 2026-10-21 — feat(web): SCR-W17 `/famiglia/[sid]/messaggi` (scrivere ai docenti della classe) e `/messaggi` per il personale (conversazioni, risposta, scrivere a una famiglia; per la presidenza segnalazioni e orari dei messaggi); conversazione in `apps/web/src/components/conversation.tsx`. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W18 in parte: pagella stampabile (`apps/web/src/components/report-card.tsx`) dal tabellone dello scrutinio chiuso; per la famiglia aperta WEBAPI-16 (elenco delle pagelle di uno studente), la scheda resta aperta.
- 2026-10-21 — feat(web): SCR-W19 in `/segreteria/studenti/[id]` «Famiglia e persone autorizzate» (tutori con accesso, esclusione e ripristino per decreto, deleghe al ritiro con revoca, maggiore età) e «Moduli e consensi» (autorizzazioni alle uscite della classe); aperta WEBAPI-17 per gli altri moduli. E2e in `office.e2e.ts`.
- 2026-10-21 — feat(web): SCR-W20 in `/famiglia/[sid]` i moduli da firmare («Autorizzo / Non autorizzo» con scadenza) e i moduli già firmati con revoca, da `GET /me/consent-requests`. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-8 `/uscite` (proposta per classi, richiesta di autorizzazione, accompagnatori con il minimo richiesto, approvazione della presidenza, partecipanti, annullamento); con SCR-W13 e SCR-W20 il flusso è provato in un e2e dalla proposta all’avviso pagoPA della famiglia.
- 2026-10-21 — docs: WEB-1 chiusa: il cruscotto `/oggi` c’è dal 20/10 ed è provato da `apps/web/e2e/teacher.e2e.ts`; ora accetta anche le deroghe (SCR-W5).
- 2026-10-21 — docs: WEB-2 chiusa: registro di classe con firma per ruolo, supplenze, compiti con consegna, ritardi e uscite con l’ora, fuori classe e annotazioni; con SCR-W4 e SCR-W7 si annullano compiti e fuori classe e si firma per gruppo (`teacher.e2e.ts`, `register.e2e.ts`).
- 2026-10-21 — docs: WEB-3 chiusa: agenda con `POST /assessments/check`, comunicazioni con presa visione e colloqui prenotati dalla famiglia c’erano già (`family.e2e.ts`).
- 2026-10-21 — docs: WEB-12 chiusa con SCR-W8, SCR-W9, SCR-W10 e SCR-W11.
- 2026-10-21 — feat(web): WEB-4 `/segreteria/calendario` (date delle lezioni, giorni della settimana, base del monte ore, festività, chiusure per scuola, plesso o classe con annullamento) e `/segreteria/parametri` (limiti delle verifiche con la delibera del collegio, maggiorenni, scadenze di PEI/PDP/PFI); aperta WEBAPI-18 per leggere i parametri. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-5 esiti dello scrutinio finale con carenze, prove di settembre ed esito finale, verbale dello scrutinio (`apps/web/src/components/scrutiny-outcomes.tsx`); `/recupero` (corsi, sportelli, potenziamento con candidati dalle carenze, registro degli incontri, esito) e `/famiglia/[sid]/corsi`. La pagella per la famiglia resta in SCR-W18 (WEBAPI-16). E2e del recupero in `admin.e2e.ts`; gli esiti non hanno ancora un e2e (serve uno scrutinio finale completo).
- 2026-10-21 — feat(web): WEB-7 `/famiglia/[sid]/deleghe` (il genitore delega e revoca il ritiro) e `/notifiche` (preferenze per tipo e canale, collegamento nel piede della barra laterale); con SCR-W17, SCR-W19 e SCR-W20 il resto della scheda. E2e in `admin.e2e.ts`.
- 2026-10-21 — feat(web): WEB-10 `/segreteria/importa` (studenti, genitori, docenti da CSV con anteprima riga per riga, esportazione degli studenti) e «Passaggio al nuovo anno» in `/segreteria/anno` con anteprima e conferma (`apps/web/src/components/rollover.tsx`). E2e in `office.e2e.ts`.
- 2026-10-21 — feat(web): WEB-13 `/statistiche` (scuola, ore non firmate, rischio, voti per materia con distribuzione, assenze rispetto al limite), `/prenotazioni` (risorse e settimana delle prenotazioni), `/libri` (proposta con ISBN, delibera del collegio, elenco per classe), `/competenze` (modello, livelli per asse con motivazione, rilascio). E2e in `admin.e2e.ts`.
- 2026-10-21 — ci: WEBT-1 job `e2e` in `.github/workflows/ci.yml` (Postgres pulito, `.env` da `.env.example`, migrazioni, build dell’API, Chromium, Playwright, tracce come artefatto); la prima esecuzione attende il repository remoto (INF-1). Nota in `docs/known-issues.md`: gli e2e assumono un giorno feriale.
- 2026-10-21 — test(web): la prova della palette aspetta che il cruscotto sia caricato prima di ⌘K (falliva a volte dopo altri test, ora la sessione legge anche `GET /me/permissions`). E2e: 35 test in 7 file, verdi sulle porte 3200/3201.
