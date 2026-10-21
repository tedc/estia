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
| La risposta di login contiene il token di sessione nel corpo: valutare se toglierlo per i browser | `apps/api/src/auth` | |
| Modifica della scala dei voti e dei metodi di accesso della scuola dall'API | `apps/api`        |     |
| Test end-to-end della webapp nella CI (i test ci sono: `pnpm --filter @registro/web e2e`) | `.github/workflows/ci.yml` | |
| Correzione tracciata degli argomenti di lezione entro la giornata (da valutare con l'uso) | `docs/data-model.md` | |
| Formato degli errori API uniforme (filtro globale → `ApiErrorSchema`) | `apps/api`               |     |
| Logging strutturato con id della richiesta, senza dati personali  | `apps/api`                   |     |
| Dockerfile di produzione per api e web                            | `docker/`, `docs/deploy.md`  |     |
| Icone PNG 192/512 per l'installazione PWA (oggi solo SVG)         | `apps/web/public`            |     |
| Cruscotto (`GET /me/today`): soglia della sufficienza per scuola (oggi 6) e calendario delle chiusure (oggi conta anche i festivi) | `apps/api/src/today` | |
| Verifiche: modifica dei limiti dall'API, scelta dei tipi che contano, verifiche per gruppo (lingue, articolazioni) | `apps/api/src/agenda` | |
| Supplenze: ore da firmare in `GET /me/today`, supplente che svolge la propria materia, ore a disposizione nell'orario | `apps/api/src/substitutions` | |
| Presenze: `clockTime` e autorizzazione obbligatori per ritardi e uscite quando la webapp li invia | `apps/api/src/register` | |
| Religione: gruppi dell'attività alternativa e docente che la tiene; giudizio dell'attività alternativa | `apps/api/src/presence` | |
| Annotazioni: uscite di più giorni, partecipanti a un'uscita, effetto di sciopero e assemblea sulle ore da firmare | `apps/api/src/class-events` | |
| Provvedimenti: verifica di tipi e limiti con lo Statuto vigente (L. 150/2024), organo di garanzia, comunicazione alla famiglia, effetto sulla frequenza | `apps/api/src/discipline` | |
| Ore obbligatorie: soglie per scuola dall'API, ore extracurricolari di orientamento (classi I e II), monte minimo PCTO per tipo di istituto (da verificare), referente di Educazione civica | `apps/api/src/mandatory-hours` | |
| Sicurezza: lista di evacuazione per plesso o scuola, segnale delle note sanitarie nella lista, traccia delle letture rifiutate | `apps/api/src/safety` | |
| Comunicazioni: allegati (serve lo storage), notifiche email/push, paginazione di `GET /me/communications`, risposta o adesione (oltre la presa visione) | `apps/api/src/communications` | |
| Colloqui: orari ricorrenti (ogni martedì 10-11 a blocchi), colloqui generali, collegamento online, promemoria | `apps/api/src/meetings` | |
| Orario: orari delle ore per plesso (oggi uno per scuola), calendario delle chiusure, monte ore personalizzato per studente, importazione da software d'orario | `apps/api/src/timetable` | |
| Scrutini: ricalcolo delle proposte dopo l'apertura, giudizi di religione e attività alternativa, esito (ammesso, non ammesso, giudizio sospeso), verbale, tabellone e pagella, coordinatore per classe (oggi ruolo di scuola), modifica della soglia dall'API | `apps/api/src/scrutiny` | |
| PEI e PDP: vocabolario delle misure comuni, versione «in vigore» solo dopo l'approvazione del GLO; traccia dei tentativi di accesso rifiutati, approvazione e firma del GLO, allegati, conservazione da concordare con il DPO | `apps/api/src/student-plans` | |
| API per la webapp: comunicazioni inviate da me (`GET /me/communications/sent`): oggi l'autore ritrova solo quelle in cui è anche destinatario | `apps/api/src/communications` | |
| API per la webapp: tutori di uno studente (`GET /students/:id/guardianships`), per la scheda della segreteria | `apps/api/src/people` | |
| API per la webapp: collegare uno studente al suo account (`POST /students/:id/account`); oggi lo fa solo lo script di prova | `apps/api/src/people` | |
| API per la webapp: argomenti delle lezioni per famiglie e studenti («fatto in classe oggi»); `GET /classes/:id/lessons` risponde 403 | `apps/api/src/register` | |
| API per la webapp: nome della classe in `GET /me/students` o nella scheda (le famiglie non leggono `/classes`) | `apps/api/src/me` | |
| API per la webapp: cruscotto della segreteria (ore non firmate di ieri per classe, giustificazioni oltre N giorni, famiglie senza primo accesso, coordinatore per classe) | `apps/api/src/today` | |
| API per la webapp: medie per periodo e statistiche di classe (oggi la web mostra le medie dell'anno di `/overview`) | `apps/api/src/students` | |
| API per la webapp: orario e agenda del docente su tutte le classi (`GET /me/timetable`, `GET /me/agenda`); oggi la web fa una chiamata per classe | `apps/api/src` | |
| API per la webapp: maggiore età in `GET /me/students`, per mostrare allo studente se può giustificarsi | `apps/api/src/me` | |

## Schermate da fare (webapp)

Compiti piccoli e autosufficienti per chi lavora con poco contesto: leggi solo `apps/web/AGENTS.md`
e usa il comando `/nuova-schermata` (`.opencode/commands/nuova-schermata.md`). Per ognuno:
endpoint, schermata da copiare, controllo, quando è finito. Il controllo è sempre
`pnpm lint && pnpm --filter @registro/web typecheck && pnpm --filter @registro/web test && pnpm layers`;
«finito» vuol dire anche: voce nella barra laterale per i ruoli giusti, stato vuoto che dice cosa
fare, nessun errore di axe, riga in `docs/devlog.md`.

**Con l'API che c'è già**

| Schermata | Endpoint | Esempio da copiare | Finito quando | Chi |
|-----------|----------|--------------------|---------------|-----|
| Gruppi di classe (religione, lingue, articolazioni) in segreteria | `GET/POST /study-groups`, `POST /study-groups/:id/members` | `/segreteria/classi` | si crea un gruppo e ci si aggiungono iscritti di una classe | |
| Ritiro o trasferimento in uscita nella scheda della segreteria | `POST /enrollments/:id/end` | `/segreteria/studenti/[id]` (Cambia classe) | lo studente sparisce dalla classe dal giorno dopo e lo storico resta | |
| Annullare un'attività di PCTO, un provvedimento, una nota sanitaria | `POST /pcto-activities/:id/cancel`, `/disciplinary-measures/:id/cancel`, `/health-notes/:id/cancel` | `studenti/[id]` (Esoneri, «Annulla») | ogni voce ha «Annulla» con motivo per chi può | |
| Annullare un compito assegnato e un fuori classe | `POST /homework-assignments/:id/cancel`, `POST /out-of-class/:id/cancel` | `apps/web/src/components/register/hours-table.tsx` | dalla riga dell'ora e dall'appello | |
| Accettare una giustificazione in deroga (coordinatore) | `POST /justifications/:id/accept` con `countsAsDerogation` | `/oggi` (Da sistemare) | casella «Rientra nelle deroghe» accanto ad «Accetta» | |
| Lista di evacuazione a un'ora esatta | `GET /classes/:id/evacuation-list?time=HH:MM` | `/classi/[id]/evacuazione` | campo ora accanto alla scelta dell'ora | |
| Lezioni di un gruppo (religione, lingue) nel registro | `POST /lessons` con `studyGroupId` | `apps/web/src/components/register/hours-table.tsx` | il docente di un gruppo firma solo per il gruppo | |

**In attesa dell'API (il backend le sta scrivendo; rotte e voci di menu ci sono già, con `ComingSoon`)**

| Schermata | Rotta pronta | Mockup | Esempio da copiare | Finito quando | Chi |
|-----------|--------------|--------|--------------------|---------------|-----|
| Circolari: bozza, firma del DS, numero, protocollo, pubblicazione, presa visione e chi manca | `/segreteria/circolari` | `Circolare.dc.html` | `/comunicazioni/nuova` e `/comunicazioni/[id]` | una circolare va da bozza a pubblicata con l'iter visibile | |
| Protocollo | `/segreteria/protocollo` | — | `/segreteria/studenti` | si registra e si cerca un documento | |
| Albo online | `/segreteria/albo` | — | `/segreteria/anno` | si pubblica e si ritira un atto con le date | |
| Amministrazione trasparente | `/segreteria/trasparenza` | — | `/segreteria/classi` | le sezioni si aggiornano e mostrano la data | |
| Sportello del personale (ferie e permessi, ore scoperte) | `/segreteria/personale` | — | `/segreteria/supplenze` | una richiesta si approva e l'ora scoperta va in supplenze | |
| Pagamenti pagoPA | `/segreteria/pagamenti` | — | `/segreteria/studenti` | un avviso per classe con lo stato dei pagamenti | |
| Organi collegiali: convocazione, presenze, verbale durante la seduta, delibere | `/organi` | `Seduta.dc.html` | `/classi/[id]/scrutinio` | si apre una seduta, si scrive il verbale per punto e si registra una delibera | |
| PFI dei tutorati | `/pfi` | `PFI.dc.html` | `apps/web/src/components/plan-view.tsx` | bilancio, obiettivi per asse e revisioni in versioni | |
| Documenti del docente (piano di lavoro, programma svolto, relazione, documento del 15 maggio) | `/documenti` | — | `apps/web/src/components/plan-view.tsx` | il programma svolto parte dagli argomenti firmati | |
| Messaggi tra famiglie e docenti | `/famiglia/[sid]/messaggi` | `Genitore.dc.html` | `/comunicazioni/[id]` | una famiglia scrive a un docente negli orari ammessi | |
| Pagelle | `/famiglia/[sid]/pagelle` | — | `apps/web/src/components/student-grades.tsx` | la pagella del periodo chiuso si legge e si scarica | |
| Tutori senza accesso, deleghe al ritiro, consensi e uscite nella scheda della segreteria | `/segreteria/studenti/[id]` | `SegreteriaStudente.dc.html` | stessa pagina | le sezioni «Famiglia e persone autorizzate» e «Moduli e consensi» del mockup | |
| Autorizzazioni alle uscite dal telefono della famiglia | `/famiglia/[sid]` | `FamigliaGiustifica.dc.html` | `apps/web/src/components/family.tsx` (`JustifyForm`) | «Autorizzo / Non autorizzo» con scadenza | |

## P2

| Voce                                                              | Dove                         | Chi |
|-------------------------------------------------------------------|------------------------------|-----|
| Storage file S3-compatibile in UE (scegliere: Garage, SeaweedFS, servizio gestito) | `docs/decisions.md` |   |
| pg-boss per job in background (quando serve il primo job)         | nuova app worker             |     |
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
| Interfaccia web completa: cruscotto, registro di classe, voti, agenda, comunicazioni, colloqui, orario, scrutini, PEI/PDP, segreteria, famiglie e studenti, ⌘K, evacuazione | 2026-10-21 |
| Test end-to-end della webapp con Playwright e axe (manca solo la CI) | 2026-10-21 |
