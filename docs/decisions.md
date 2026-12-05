# Decisioni

Ogni voce: data, decisione, perché, alternative scartate. Le voci non si cancellano: una
decisione superata si segna come tale e si rimanda a quella nuova.

## 2026-11-22: minisito generato con Jekyll

Scelta dell'umano: passare il minisito a Jekyll per condividere layout, header, navigazione e footer
senza ripeterli nelle cinque pagine. Supera per la generazione la scelta del 20/11 dell'HTML diretto:
design, animazioni, URL `.html` e link relativi restano invariati. Nessun tema o plugin aggiunto.
Ruby/Bundler e Jekyll servono solo alla build; nessuna dipendenza nuova per il registro.
GitHub Pages pubblica soltanto l'output generato, controllato prima del caricamento. Guida in
`docs/site.md`; l'HTML diretto resta scartato perché duplica gli elementi comuni.

## 2026-11-20: ORD-1, dove sta l'ordine di scuola e l'unicità delle classi

Decisione dell'umano. Il registro serve ogni ordine di scuola, anche più ordini nella stessa scuola.

- **L'ordine si scrive sulla classe** (`class_groups.school_level`). Il plesso può dire il suo
  (`campuses.school_level`, facoltativo): è solo il valore iniziale delle classi nuove del plesso. Una
  classe creata senza ordine prende quello del plesso, poi l'unico che la scuola usa; con più ordini la
  segreteria lo sceglie.
- **Vocabolario**, solo in aggiunta come ogni enumerato (`packages/domain/src/vocabulary.ts` ›
  `SCHOOL_LEVELS`): `infanzia`, `primaria`, `secondaria_primo_grado`, `secondaria_secondo_grado`,
  `cpia_alfabetizzazione`, `cpia_primo_livello`, `adulti_secondo_livello`. I client tollerano valori
  sconosciuti.
- **Unicità delle classi**: (scuola, anno, ordine, anno di corso, sezione), con `NULLS NOT DISTINCT`.
  Migrazione non solo additiva, approvata dall'umano con il SQL rivisto (ORD-2, `0286_ord_2_school_levels.sql`).
- **Dati di oggi**: tutte le classi esistenti diventano secondaria di secondo grado.
- **Infanzia**: la sezione non ha anno di corso (`level` vuoto solo per l'infanzia, controllo nel
  database); le sezioni miste di 3, 4 e 5 anni si leggono dall'età sullo studente (ORD-20).
- **Anni per ordine**: primaria 1–5, secondaria di primo grado 1–3, di secondo grado 1–5; CPIA
  alfabetizzazione 1–2 (A1, A2), CPIA primo livello 1–2 (primo e secondo periodo didattico), adulti
  secondo livello 1–3 (tre periodi didattici, DPR 263/2012): un `level` per periodo, da verificare con
  ORD-23 e ORD-30.
- **Modelli di documento** (DOC-1): gli ordini a cui si applica un modello sono gli stessi
  `SCHOOL_LEVELS`; l'elenco locale provvisorio di DOC-1 aveva le stesse chiavi ed è stato tolto.

## 2026-11-20: tutti gli ordini di scuola, e ogni documento compilato nel registro

**Decisione dell'umano.** Il registro copre ogni ordine: infanzia, primaria, secondaria di primo e
di secondo grado, CPIA e istituti comprensivi e omnicomprensivi, non solo le superiori. Gli ordini
sono dati (sulla classe, con le regole per ordine e i valori di legge come iniziali che la scuola
cambia dove la legge glielo lascia). Piano: `docs/plans/2026-11-20-tutti-gli-ordini.md`, schede
ORD-1…ORD-30.

**Decisione dell'umano.** Ogni documento che oggi si scarica dal sito, si compila a mano e si manda
per email alla segreteria didattica (piano di lavoro, programma svolto, relazioni, progetti, uscite e
ogni altro modulo) si compila nel registro: un motore solo di modelli della scuola, precompilati dai
dati del registro, consegnati alla segreteria con scadenze e cruscotto, firmati e annullabili con
motivo, sempre anche su carta. Piano: `docs/plans/2026-11-20-documenti-automatici.md`, schede
DOC-1…DOC-26 (la gestione documentale prima riservata a DOC-* continua da DOC-27).

**Scartato.** Un modulo per ogni documento (le scuole hanno modulistiche diverse); limitarsi alle
superiori per la prima versione.

## 2026-11-20: minisito Estia statico, separato dall'app

**Decisione.** Per la presentazione pubblica chiesta dall'umano, cinque pagine HTML con un CSS
e un SVG condivisi in `site/`, pubblicabili con GitHub Pages. Nessun framework, build o nuova
dipendenza: non servono backend o accessi ai dati. Link relativi compatibili con il prefisso
del repository. Il workflow carica solo il sito; controlli offline di link, ancore e struttura
in `pnpm site:check`, incluso nel check globale. Guida `docs/site.md`.
**Perché.** La webapp Next usa servizi autenticati e output standalone: non va trasformata in
export statico per ospitare la presentazione. Non si pubblica tutta `docs/`, che include studi
e documentazione interna. Funzioni di sviluppo e integrazioni reali restano distinte nei testi.
**Da completare.** Revisione dell'umano, scelta del pittogramma e disponibilità nome/marchio;
repository remoto, abilitazione Pages e primo push/deploy con autorizzazione. Nessun URL
pubblico o contatto inventato, nessuna pubblicazione eseguita in questa sessione.

## 2026-11-19: Estia, marchio distinto dai colori operativi

**Aggiornamento, stesso giorno.** Prima palette e tipografia rifiutate dall'umano; pittogramma
solo parzialmente convincente. Si prova una direzione «contemporanea ma non elettrica» nella
tavola, blu ardesia e sans. Nessuna applicazione della seconda proposta all'app prima della
revisione. La separazione dai colori operativi resta valida; terracotta non è una scelta approvata.

**Seconda revisione, stesso giorno.** Colori e Helvetica Neue dello studio 02 piacciono all'umano;
si chiede più personalità nell'azzurro, nel segno e un payoff. Studio 03 solo in anteprima:
fiordaliso #496FA6, «e» aperta e soglia più decisa a confronto, «La scuola è di tutti.» oppure
«La scuola, insieme.». Segno e payoff restano da approvare; nessun nuovo asset dell'app modificato.

**Decisione.** L'umano sceglie il nome Estia, riferimento al focolare civico e allo spazio comune.
Prima direzione visiva proposta: terracotta e avorio per il marchio, soglia aperta con una persona
al centro; il prodotto conserva Titillium Web, blu istituzionali e colori semantici. Nessun nuovo
font o dipendenza. Master SVG e PNG PWA condividono il segno; README e publiccode espongono Estia.
Non si rinominano package, database, cookie, storage o identità dell'app installata e non si
sostituisce il termine funzionale «registro». Guida `docs/brand.md`, tavola `docs/design/estia.html`.
**Alternative.** Non estendere il terracotta ad azioni e stati: confonderebbe i significati
esistenti; non limitare il marchio al blu istituzionale: deve distinguersi senza imitare il Ministero.
**Da verificare.** Approvazione della proposta visiva, disponibilità di marchio e dominio prima
del lancio; allineamento mirato dei testi backend rimasto in INF-3.

## 2026-10-21: notifiche per email con un client SMTP nostro

**Decisione.** Il worker manda il canale email per SMTP (`NOTIFY_TRANSPORT=email`, variabili
`SMTP_*`) con un client minimo scritto sui socket di Node (`apps/api/src/worker/smtp.ts`): nessuna
dipendenza nuova. STARTTLS obbligatorio con certificato verificato (o TLS dalla porta 465);
credenziali solo dentro TLS; testo in chiaro solo verso un server sulla stessa macchina (sviluppo e
test). Il messaggio dice solo il tipo di novità e porta al registro: mai il voto, il nome o il
testo dell'atto (`notificationMail` in `apps/api/src/worker/email.ts`). L'indirizzo si legge alla
consegna con il ruolo `registro_auth`. Un rifiuto del server si riprova fino a `failed`, anche per
il riepilogo del giorno; un giro andato male non ferma il worker. Il canale push resta al log
(NOT-3). Il worker resta in `apps/api` (stesso codice e configurazione), non un'app separata.
Chiude NOT-2.
**Da decidere.** Il fornitore SMTP con server nell'UE e il suo accordo di trattamento (art. 28
GDPR); se un giorno serve DKIM o un invio massivo, valutare una libreria matura al posto del client
minimo.

## 2026-10-21: uscita di una parte della classe e accompagnatori assenti

**Decisione.** Una classe è «fuori» per un'uscita solo quando una quota dei suoi iscritti quel
giorno sono partecipanti autorizzati: parametro della scuola `trip_class_away_percent`
(`POST /school/trip-settings`, 0121), **100 per default** (tutti). Sotto la quota la lezione
continua per chi resta: il docente che non accompagna firma l'ora e la vicepresidenza la vede
(`classAwayOnTrip` in `packages/domain/src/trips.ts`, `tripHoursOfClasses`). Gli accompagnatori
di un'uscita approvata sono assenti nelle ore dell'uscita (`tripCompanionAbsences`): le loro ore
nelle altre classi, e nella classe se resta qualcuno, compaiono tra le ore scoperte di
`GET /cover/dashboard`, e non sono tra i docenti liberi. Chiude TRIP-3.
**Da decidere con l'umano.** La quota (tutti? la maggioranza?): il default 100 è la scelta
prudente, perché nessuno studente resta senza lezione registrata. Da verificare con la prassi delle
scuole e il regolamento d'istituto.

## 2026-10-21: moduli che richiedono entrambi i genitori

**Decisione.** Un modulo può chiedere la risposta di tutti i genitori o tutori che possono agire
(`allGuardians`, colonna `consent_forms.all_guardians`). Ogni genitore risponde per sé in una
tabella nuova (`consent_guardian_answers`, 0119/0120), così l'indice «una risposta per richiesta»
di `consent_responses` resta com'è (niente migrazione non additiva): la risposta della richiesta si
scrive quando tutti hanno accettato, o subito al primo rifiuto (`jointConsentAnswer`). Revocare la
risposta annulla anche quelle dei singoli genitori: rispondono di nuovo tutti. Lo studente
maggiorenne risponde da solo. Chiude CON-1.
**Da verificare.** C.c., art. 316 e 337-ter: quali moduli sono «di maggiore interesse» (qui lo
sceglie chi pubblica il modulo) e se un genitore può revocare da solo il consenso dato da entrambi.
**Aperto.** Un genitore non ritira la propria risposta finché l'altro non ha risposto.

## 2026-10-21: gruppo e appello dell'attività alternativa alla religione

**Decisione.** L'attività alternativa è un gruppo di studio di tipo `religion_alternative` (anche
tra più classi) in cui la segreteria mette solo chi l'ha scelta per l'anno
(`not_alternative_activity`); il suo docente ha una cattedra sul gruppo (`teachings.study_group_id`)
e il suo appello (`GET /study-groups/:id/roll-call`, anche per gli altri gruppi) mostra i membri
con la presenza della loro classe quel giorno. Nessuna tabella nuova. Chiude REG-5.
**Aperto.** Il docente del gruppo vede l'appello ma non registra assenze: le scrive il registro
della classe dello studente. Se serve, è una scheda nuova.

## 2026-10-21: elaborato di cittadinanza con 6 in comportamento

**Decisione.** Uno studente sospeso con 6 in comportamento ha l'esito di settembre solo dopo la
valutazione dell'elaborato critico di cittadinanza attiva (`citizenship_essays`, 0117/0118):
la registra il coordinatore del consiglio a scrutinio chiuso (`POST
/scrutinies/:id/citizenship-essays`, argomento, data, voto); l'ammissione vuole l'elaborato
sufficiente (`essay_missing`, `essay_insufficient` in `checkDeferredOutcome`), la non ammissione
resta motivata. Una valutazione su cui poggia l'esito non si annulla prima dell'esito. Il voto di
comportamento resta 6. Chiude SCR-5.
**Da verificare.** L. 150/2024 e DPR 122/2009 come modificato (art. 4): chi assegna l'elaborato e
quando, se la sufficienza dell'elaborato cambia il voto di comportamento, e il caso dell'ultimo anno
(elaborato all'esame di Stato), qui non gestito.

## 2026-10-21: ritiro dalla frequenza entro il 15 marzo

**Decisione.** Chi si ritira (fine dell'iscrizione con motivo `withdrawn`) entro il 15 marzo non è
nello scrutinio finale e non conta come ripetente; chi si ritira dopo resta nello scrutinio finale
con l'anno non valido (`withdrawalEffect` in `packages/domain/src/secretariat.ts`,
`apps/api/src/students/withdrawals.ts`): la validità è `over_limit` con `withdrawnOn` e l'unico
esito ammesso è «anno non valido». Uno studente con l'anno non valido è escluso dallo scrutinio
(DPR 122/2009, art. 14, c. 7): non servono i voti, e alla chiusura non ha media né credito. Chiude
SEG-3.
**Da verificare.** C.M. 20/2011 e prassi: la data del 15 marzo (qui `WITHDRAWAL_DEADLINE`,
parametro della regola) e se il ritiro tardivo vale come non ammissione ai fini della ripetenza.

## 2026-10-21: tetti di spesa dei libri di testo, per anno di corso

**Decisione.** La presidenza imposta i tetti di spesa dei libri obbligatori per anno di corso (1–5)
e la quota di sforamento ammessa con delibera motivata (`POST /school/textbook-caps-settings`,
colonne `schools.textbook_caps_cents` e `textbook_cap_tolerance_percent`, 10% di default). L'elenco
della classe e `GET /textbook-adoptions/costs` (proposte comprese, per il collegio prima della
delibera) segnalano `overCap` e `overTolerance`; i libri senza prezzo sono contati a parte. È un
avviso, non un blocco: decide il collegio. Chiude TXB-1.
**Da verificare.** DM 43/2012 (tetti per tipo di scuola e anno), DM 781/2013 (sforamento entro il
10% con delibera motivata, riduzioni per i testi solo confermati o in versione digitale): i valori
li copia la scuola; un tetto diverso per indirizzo nello stesso anno non è gestito.

## 2026-10-21: limiti di ferie e permessi per persona, dal contratto

**Decisione.** La segreteria registra il contratto di una persona per quanto conta per le assenze
(`POST /staff-requests/contracts`, tabella `staff_contracts`, una riga nuova da una data, mai
modificata): inizio del servizio, ore settimanali, percentuale di part-time. I limiti della scuola
diventano personali (`personalLeaveRules` in `packages/domain/src/staff-requests.ts`): 30 giorni di
ferie nei primi tre anni di servizio, ferie in proporzione al part-time, permessi brevi fino alle ore
settimanali in un anno. `GET /staff-requests/balance` mostra il residuo; una domanda oltre il residuo
è rifiutata. Senza contratto valgono i limiti della scuola. Chiude PERS-4.
**Da verificare.** CCNL scuola 2007, art. 13 (30 giorni nei primi tre anni, anzianità contata
dall'inizio del servizio all'inizio dell'anno scolastico), art. 39 (part-time verticale e
orizzontale: qui una sola proporzione, arrotondata), art. 16 (permessi brevi entro le ore
settimanali: qui il tetto è il valore registrato). Le festività soppresse non sono contate.

## 2026-10-21: minuti dei permessi brevi da recuperare entro due mesi

**Decisione.** La banca delle ore (`GET /teachers/:id/hour-bank`) mostra i minuti dovuti ancora
aperti, dal più vecchio: i recuperi (anche le supplenze fatte per recuperare) pagano prima il debito
più vecchio; ogni debito scade due mesi dopo il suo giorno (`openOwedMinutes`, `RECOVERY_MONTHS` in
`packages/domain/src/cover.ts`) e dopo è `expired`. La trattenuta resta una decisione della scuola,
fuori dal registro. Chiude PERS-6.
**Da verificare.** CCNL scuola 2007, art. 16, c. 3: recupero «entro i due mesi lavorativi
successivi»; qui due mesi di calendario.

## 2026-10-21: invito con link monouso per chi è importato senza password

**Decisione.** Un docente importato senza password riceve un invito: l'importazione mette in
`notification_outbox` una riga `invitation` (email, subito) con solo l'id della persona; il link lo
fa il worker al momento dell'invio con il recupero password di Better Auth (token monouso, 3 giorni,
`invitationIssuer` in `apps/api/src/worker/invitations.ts`), così il token non sta mai nella coda né
nei log. Il link porta alla pagina `scegli-password` della webapp (SCR-W21). L'API da sola non manda
nulla quando si chiede un reset dall'esterno. Chiude SEG-2.

## 2026-10-21: il worker delle notifiche come secondo avvio dell'API

**Decisione.** Il worker sta in `apps/api` (`apps/api/src/worker.ts`, `pnpm --filter @registro/api worker`),
non in un'app separata: usa le stesse regole dell'API (`guardianMayAct`) senza duplicarle e senza
rompere i livelli. Si collega come `registro_app`; una funzione `SECURITY DEFINER`
(`registro_schools_with_pending_notifications`, migrazione 0111) gli dice quali scuole aprire, poi
lavora dentro `withTenant()`. Prende le righe con `FOR UPDATE SKIP LOCKED` (più copie non consegnano
due volte), ricontrolla il destinatario (un tutore escluso dopo l'evento: `skipped`), riprova fino
a 5 volte (`failed`), e nel log scrive solo la classe dell'errore. Trasporto: un log finché non ci
sono email (NOT-2) e push (NOT-3). Chiude NOT-1. Il riepilogo giornaliero (`deliverDigests`,
migrazione 0112) parte all'ora della scuola (`schools.digest_time`), in un solo messaggio per persona
e canale, con lo stesso ricontrollo dei destinatari. Chiude NOT-4.
**Scartato.** Un'app separata in `apps/`: avrebbe dovuto copiare le regole dei tutori o farle scendere nel
dominio insieme alle query.

## 2026-10-21: la firma della circolare la protocolla; il PDF firmato digitalmente dopo

**Decisione.** Quando il dirigente firma e pubblica una circolare, la stessa transazione la registra
nel protocollo in uscita, nella classe «I.1» del titolario (creata dal titolario predefinito se la
scuola non ne ha uno; `CIRCULAR_CLASS_CODE`, `titolarioClass` in `apps/api/src/protocol/`), e la
risposta porta il numero di protocollo. Chiude COM-5.
**Firma digitale del PDF.** Non ancora: serve un servizio di firma qualificata (remota, con il
certificato del dirigente) e un formato del PDF della circolare. Oggi la «firma» è l'atto di
pubblicazione del dirigente, registrato in `audit_log` e nel protocollo. Da decidere con l'umano il
fornitore della firma remota (scheda nuova quando c'è).
**Da verificare.** La classe del titolario per le circolari (I.1 o una propria della scuola).

## 2026-10-21: ricorso all'organo di garanzia

**Decisione.** `disciplinary_appeals` (migrazioni 0102, 0103): il ricorso lo presenta un tutore che
può agire sul fascicolo o lo studente maggiorenne, entro 15 giorni dalla decisione
(`checkAppeal`, `DEFAULT_APPEAL_DAYS`); uno solo in piedi per provvedimento; la decisione la
registra la presidenza una volta sola (trigger), e un ricorso accolto annulla il provvedimento con
il motivo. I motivi del ricorso non vanno in `audit_log`. Chiude REG-9.
**Da verificare.** Il termine decorre dalla comunicazione alla famiglia (DPR 249/1998, art. 5),
non dalla decisione: oggi si conta dalla decisione, la lettura più prudente; e la composizione
dell'organo di garanzia (chi registra la decisione) secondo il regolamento della scuola.

## 2026-10-21: monte minimo PCTO per tipo di istituto

**Decisione.** Ogni indirizzo (`courses.pcto_track`, migrazione 0099) è liceo, tecnico o
professionale; il monte minimo PCTO dello studente segue l'indirizzo della sua classe
(`pctoRequiredMinutes`, `DEFAULT_PCTO_MINIMUM_HOURS` in `packages/domain/src/mandatory-hours.ts`) e
torna in `GET /students/:id/pcto` (`requiredMinutes`, `null` se l'indirizzo non è indicato; un
indirizzo professionale senza tipo vale «professionale»). Chiude REG-13.
**Fonte.** L. 145/2018, art. 1, c. 784: almeno 90 ore nei licei, 150 negli istituti tecnici, 210
nei professionali, nel secondo biennio e nell'ultimo anno.
**Da verificare.** Che i valori siano ancora quelli in vigore e se la scuola possa fissarne di più
alti (oggi il parametro esiste nel dominio, non ancora per scuola).

## 2026-10-21: passaggio di consegne tra dirigenti dall'API

**Decisione.** `POST /school/principal-handover` (solo il dirigente in carica): nomina il nuovo
dirigente da una data con il decreto; il ruolo del dirigente uscente finisce il giorno prima, così
non ci sono mai due dirigenti insieme. In `audit_log` restano uscente, entrante, data e decreto.
Chiude AUTH-6. La nomina senza un uscente (reggenza improvvisa, prima attivazione) richiede
un'amministrazione della piattaforma: scheda AUTH-7 (umano).

## 2026-10-21: registrazioni di protocollo riservate

**Decisione.** Una registrazione si può dichiarare riservata alla protocollazione
(`reserved`, `reservedFor`, migrazione 0093; non si cambia dopo): numero, data, verso e classe
restano nel registro per tutti i lettori; corrispondente, oggetto, riferimenti e documento li leggono
solo il dirigente e il DSGA (`protocol.cancel`), chi l'ha registrata e le persone indicate; agli
altri appaiono come «Riservato» e il dettaglio risponde `403 reserved_entry`. Le domande dello
sportello del personale e le loro decisioni sono riservate di default (chi decide e il richiedente).
Chiude PROT-6.
**Perché.** Il protocollo lo legge tutta la segreteria; alcuni documenti (procedimenti, salute,
richieste di autorità) devono restare a pochi senza aprire buchi nella numerazione.
**Da verificare.** Se il registro giornaliero inviato in conservazione debba contenere anche
l'oggetto delle riservate (oggi l'export segue chi lo scarica).

## 2026-10-21: i criteri della scuola dall'API

**Decisione.** La presidenza legge e cambia dall'API i criteri che prima stavano solo nel database
(modulo `apps/api/src/school-settings/`, gruppi in `criteria.ts`, migrazione 0090): scrutinio
(`/school/scrutiny-settings`: arrotondamento delle proposte, carenze massime per il giudizio
sospeso), regolamento (`/school/organisation-settings`: preavviso delle convocazioni, studenti per
accompagnatore), segnali di rischio (`/school/risk-settings`), ore annue di Educazione civica e
orientamento (`/school/hours-settings`), valore di «+» e «-» (`/school/grade-scale-settings`, migrazione
0091: vale per i voti nuovi, quelli già dati tengono il valore con cui sono stati salvati). Il
personale li legge, ogni modifica va in `audit_log`. Poi anche numero legale e parità degli organi
(`/school/deliberation-settings`: organi che deliberano solo con tutti i componenti, voto del
presidente o rigetto in caso di parità) e limiti del CCNL dello sportello del personale
(`/school/staff-leave-settings`: ferie, permessi, L. 104, permessi brevi, preavviso), migrazione
0092. Chiude CAL-3, CAL-4, CAL-5, CAL-6, REG-11, DEL-3, PERS-3.
**Perché.** Sono delibere del collegio o del consiglio d'istituto, diverse da scuola a scuola; prima
si cambiavano solo a mano nel database.
**Da verificare.** I default: 33 ore di Educazione civica (L. 92/2019), 30 di orientamento
(DM 328/2022), 15 studenti per accompagnatore (C.M. 291/1992).

## 2026-10-21: la scuola toglie la password a dei ruoli del personale

**Decisione.** `schools.password_disabled_roles` (migrazione 0089) e `GET`/`POST
/school/sign-in-settings` (presidenza): per quei ruoli si entra solo con SPID o CIE
(`schoolSignInPolicy` in `packages/domain/src/sign-in.ts`, letta da `SchoolContextGuard`). Una scuola
toglie metodi e non ne aggiunge; la presidenza non può togliere la password con cui ha aperto la
sessione corrente. Chiude CAL-7.
**Perché.** Il CAD spinge verso SPID e CIE anche per il personale; alcune scuole vogliono eliminare
le password locali per i docenti, altre non possono ancora.

## 2026-10-21: il token di sessione solo nel cookie

**Decisione.** Le risposte di `/api/auth/*` non contengono più il token di sessione (`token`,
`session.token`): resta solo nel cookie `HttpOnly`. I client non browser usano lo stesso cookie
(`set-cookie` del login, poi `cookie`), come scritto in `docs/auth.md`. Chiude AUTH-5.
**Perché.** Un token nel corpo è leggibile da uno script iniettato nella pagina, e vanifica
`HttpOnly`. La webapp non lo usava.
**Scartato.** Il plugin «bearer» di Better Auth per i client non browser: per ora non ce ne sono;
le integrazioni avranno chiavi proprie, non le sessioni delle persone.

## 2026-10-21: i dati particolari con una capacità propria

**Decisione.** Piani (PEI, PDP, PFI) e riunioni del GLO, note sanitarie, provvedimenti, scelta
sulla religione ed esoneri si leggono e si registrano con la capacità `students.special`
(dirigente, vicepreside, collaboratori del DS, segreteria, ufficio alunni), non più con la sola
gestione del registro (`register.admin`). Il DSGA, che ha `register.admin` per i pagamenti e la
contabilità, non li vede. I docenti continuano a leggerli dalla loro classe (`specialRelation`,
`requireSpecialData` in `apps/api/src/common/access.ts`). Codici: `special_data_denied` per chi
amministra il registro senza la capacità; `role_required` resta per tutti gli altri. Chiude SEC-1.
**Perché.** La revisione del 21/10: allargando `register.admin` al DSGA e all'ufficio alunni, i dati
dell'art. 9 GDPR erano arrivati a chi non ne aveva bisogno.
**Da verificare.** Se l'ufficio alunni, che tiene il fascicolo dello studente, debba leggere anche i
piani e le note sanitarie, o solo sapere che esistono.

## 2026-10-21: la soglia della sufficienza delle medie è della scuola

**Decisione.** `schools.pass_mark` (6 di default, tra 1 e 10, migrazione 0087): la media sotto la
quale una materia si segnala durante l'anno (cruscotto del docente, famiglia, statistiche di
classe). La legge la presidenza con `GET /school/grade-settings` e la cambia con
`POST /school/grade-settings` dopo la delibera del collegio; ogni modifica va in `audit_log`. Il
modulo `apps/api/src/school-settings/` raccoglie i criteri della scuola. Chiude CAL-8.
**Perché.** Molte scuole segnalano già da 5,5 o considerano sufficiente un 5,75: è un criterio
deliberato, non una costante. Lo scrutinio finale resta sul 6 della legge (DPR 122/2009).

## 2026-10-21: pagine pubbliche leggibili da ogni sito, con un limite per indirizzo

**Decisione.** Le rotte `/public/…` (albo online, Amministrazione trasparente) rispondono a ogni
origine con `Access-Control-Allow-Origin: *`, solo `GET`/`HEAD` e **senza credenziali**: il sito
della scuola le legge dal browser; il resto dell'API resta per l'origine della webapp con il
cookie. Le stesse rotte hanno un limite di richieste al minuto per indirizzo (`PUBLIC_RATE_LIMIT`,
120 di default), oltre il quale rispondono 429 `too_many_requests` con `Retry-After`. Dietro un
proxy l'indirizzo vero si legge da `X-Forwarded-For` con `TRUST_PROXY=true`. Chiude ALBO-1 e ALBO-2.
**Perché.** L'albo deve stare sul sito istituzionale della scuola (L. 69/2009, art. 32): una pagina
che lo incorpora deve poterlo leggere. Senza credenziali, un sito estraneo non vede nulla che non sia
già pubblico. Il limite protegge il database da cicli e crawler.
**Scartato.** Una pagina HTML pubblica generata dall'API: la grafica è del sito della scuola.
**Limite noto.** Il contatore è in memoria per istanza: con più istanze il limite vale per istanza.

## 2026-10-21: log in JSON, per modello di rotta, senza dati personali

**Decisione.** L'API scrive una riga JSON per evento su standard output (`JsonLogger`,
`apps/api/src/common/logger.ts`, livello `LOG_LEVEL`): una riga per richiesta con `requestId`,
metodo, **modello della rotta** (`/students/:id/grades`, mai l'URL con id e query), stato e
millisecondi; un errore inatteso con classe, codice e righe dello stack, **senza il messaggio**, che
può citare i dati che hanno violato una regola. Better Auth passa dallo stesso logger, solo con il
messaggio. Chiude API-2.
**Perché.** I log escono dal perimetro del database (piattaforma, conservazione): non devono
contenere dati personali (`docs/rules/privacy-ai.md`). Il modello di rotta basta per capire cosa è
successo; l'id della richiesta lega il log alla risposta che ha visto la persona.
**Scartato.** pino di Fastify con i serializzatori: scrive l'URL completo, e va filtrato campo per
campo.

## 2026-10-21: l'archivio pubblico dell'albo senza oggetto

**Decisione.** Nelle pagine pubbliche (`GET /public/schools/:code/notices?view=archive`) un atto il
cui periodo è finito mostra numero, tipo, date e stato, ma non l'oggetto né il motivo
dell'annullamento (`null`); il documento non era già scaricabile. Durante il periodo restano visibili.
L'ufficio continua a leggere tutto da `GET /albo/notices`.
**Perché.** Le linee guida del Garante del 2014 sulla pubblicazione online chiedono che i dati
personali escano dall'albo alla fine del periodo; l'oggetto («Decreto di nomina di …», graduatorie)
spesso li contiene, e prima restava pubblico per sempre.
**Da verificare.** Se l'archivio storico pubblico debba esistere del tutto, o se una scuola possa
scegliere di mostrare l'oggetto degli atti senza dati personali (parametro della scuola).

## 2026-10-21: niente partner di pagamento finto in produzione

**Decisione.** `NODE_ENV=production` rifiuta `PAYMENTS_DRIVER=fake` all'avvio; senza un valore, in
produzione i pagamenti sono spenti (`none`: ogni operazione risponde 503 `payments_unavailable`).
Il pagamento simulato rifiuta una data futura o precedente all'avviso.
**Perché.** La revisione del 21/10: con il solo driver finto, in produzione la segreteria poteva
segnare pagato un avviso senza denaro (e il pagamento non si annulla), e le famiglie ricevevano codici
avviso che pagoPA rifiuta.

## 2026-10-21: un ufficio assegna solo i ruoli di cui ha già i poteri

**Decisione.** `mayGrantRole` (`packages/domain/src/permissions.ts`): il dirigente assegna ogni ruolo
tranne il proprio; chiunque altro gestisca il registro assegna solo un ruolo le cui capacità ha già,
più l'insegnamento (la segreteria iscrive i docenti). Nessuno, tranne il dirigente, assegna un ruolo
a sé stesso (`not_for_yourself`). Così i referenti (inclusione, Educazione civica, PCTO) li nomina il
dirigente. Chiude RUO-3.
**Perché.** La revisione del 21/10 ha trovato che l'ufficio alunni poteva darsi il ruolo di
segreteria o di ufficio del personale (assenze del personale, banca delle ore) o di referente per
l'inclusione (scadenze dei piani): un'escalation dei privilegi.
**Scartato.** Una tabella a mano «chi assegna cosa»: si disallinea alla prima capacità nuova.
**Da verificare.** Se nella prassi la segreteria del personale registra anche gli incarichi dei
referenti su decreto del dirigente: oggi serve il dirigente.

## 2026-10-21: la dirigenza e il DSGA li nomina solo il dirigente

**Decisione.** Con i ruoli del personale chiunque avesse la gestione del registro (anche l'ufficio
alunni) poteva dare a qualcuno il ruolo di dirigente o di vicepreside. Ora i ruoli di dirigenza e il
DSGA (`LEADERSHIP_ROLES`) li assegna solo il dirigente (`mayGrantRole`), e il ruolo di dirigente non
si assegna dall'API: il primo dirigente nasce con la scuola.
**Perché.** Un ufficio non deve potersi dare, o dare a un altro, i poteri della presidenza.
**Da valutare.** Passaggio di consegne tra dirigenti (reggenza, nuovo incarico), che oggi richiede
un intervento sul database.

## 2026-10-21: pagamenti pagoPA dietro un'interfaccia verso il partner, con il solo driver finto

**Decisione.** Un avviso di pagamento (`payment_notices`) è una posizione debitoria per uno
studente: chi ha la capacità `payments.manage` (dirigente, DSGA, segreteria, ufficio alunni) li
emette per uno studente, per tutti gli iscritti di una classe o per i partecipanti di
un'uscita (`field_trips`, voce 6) in un colpo, uno per studente, con finalità, causale (al più
140 caratteri), importo in centesimi e scadenza non passata. Il debitore è lo studente,
identificato dal codice fiscale che pagoPA richiede: se manca (o non è valido) anche per un solo
studente la richiesta si rifiuta tutta (`debtor_tax_code_missing`, `debtor_tax_code_invalid`) e
nessuna posizione si apre. Il pagatore è il genitore, che lo indica sul canale pagoPA: il
registro non lo registra. Il registro non parla con pagoPA: parla con un partner tecnologico o
intermediario attraverso `PaymentGateway` (aprire la posizione e ottenere IUV e codice avviso,
annullarla, leggerne lo stato), scelto da `PAYMENTS_DRIVER` come lo storage degli allegati.
Esiste solo il driver finto (`fake`, predefinito): posizioni in memoria, IUV con codice di
segregazione 99 (codici avviso che iniziano per 399, riconoscibili), pagamento simulato con
`POST /payment-notices/:id/simulate-payment`, che con un altro driver risponde 404; un valore
diverso da `fake` fa fallire l'avvio con un messaggio che rimanda a `docs/gaps.md`. Lo stato è
calcolato: annullato, pagato (data e identificativo del pagamento riportati dal partner, una
volta sola, `refresh` li legge), scaduto dal giorno dopo la scadenza, altrimenti da pagare. Un
avviso non si modifica: si annulla con motivo, prima presso il partner e poi nel registro, e
mai dopo il pagamento (un rimborso è un altro atto). La famiglia (genitori non esclusi, come
per il resto del fascicolo) e lo studente maggiorenne vedono gli avvisi dello studente, i
docenti no; alla creazione la famiglia riceve la notifica `payment` (valore nuovo in fondo a
`NOTIFICATION_KINDS`). In `audit_log` vanno numero, finalità, importo e scadenza, mai codice
fiscale o nomi.

**Perché.** Le scuole incassano contributi, quote di viaggi e assicurazione con pagoPA (oggi
con PagoInRete o con il partner della segreteria digitale): un'interfaccia stretta tiene il
registro indipendente dal partner scelto e permette di sviluppare e provare tutto il flusso
senza un'adesione vera. La posizione si apre presso il partner dentro la transazione del
registro: se la transazione fallisce dopo, la posizione resta orfana presso il partner, e il
driver vero dovrà usare l'id dell'avviso come chiave di idempotenza e riconciliare
(`docs/gaps.md`).

**Da verificare.** L'obbligo per le pubbliche amministrazioni, scuole comprese, di accettare i
pagamenti attraverso pagoPA (art. 5 del CAD, D.Lgs. 82/2005, e Linee guida AgID per
l'effettuazione dei pagamenti elettronici a favore delle PA; per le scuole la nota del
Ministero sull'uso di PagoInRete del 2020) e se la scuola debba passare per PagoInRete o possa
usare un altro partner tecnologico. Che i contributi scolastici siano volontari e non
obbligatori (note ministeriali del 2012 e 2013 sui contributi delle famiglie): la finalità
`contribution` non lo impone, la causale deve dirlo e nessuna conseguenza nel registro dipende
dal pagamento. Quali dati personali passano al partner (oggi codice fiscale, nome e cognome
dello studente, causale, importo, scadenza), con quale ruolo (responsabile del trattamento,
art. 28 GDPR) e che la causale non contenga dati particolari (per esempio una dieta o una
disabilità). Se il debitore debba essere lo studente o il genitore che ne ha la responsabilità.

## 2026-10-21: sportello del personale con protocollo automatico e assenze generate dall'approvazione

**Decisione.** Le domande del personale stanno in `staff_requests` (ferie, permessi retribuiti,
per motivi personali o familiari, brevi, L. 104/1992, sindacali, congedi, malattia, sciopero).
Alla presentazione la domanda si registra nel protocollo in entrata con `registerProtocolEntry`
nella stessa transazione, classificata «VII.4 Assenze» del titolario predefinito; se la scuola
non ha ancora un titolario, il caso d'uso crea solo «VII Personale» e «VII.4 Assenze» dal
predefinito (il protocollo vuole sempre una classe); se la scuola ha un suo titolario senza
VII.4, la domanda si rifiuta (`protocol_class_missing`) invece di aggiungere classi a un piano
altrui. Anche la decisione si protocolla, in uscita, con la stessa classe. L'oggetto è neutro
e uguale per ogni tipo («Istanza del personale dal … al …», dalla revisione del 21/10: prima
«Comunicazione di assenza» distingueva malattia e sciopero dalle richieste): il protocollo è
letto da tutta la segreteria. Chi decide si fissa alla presentazione dai ruoli del richiedente:
il dirigente (capacità `staff_requests.decide_teachers`) per i docenti e per il DSGA, il DSGA
(`staff_requests.decide_ata`) per il personale ATA; il dirigente non decide quelle ATA e
nessuno decide la propria; le assenze del dirigente non passano dallo sportello. La decisione è
una sola (trigger), il rigetto vuole il motivo, il richiedente ritira solo prima della decisione.
L'approvazione crea nella stessa transazione l'assenza del personale (`staff_absences`, tipo
dalla domanda: ferie, permessi e congedi `leave`, permesso breve `short_permit`, sindacale
`union`, L. 104 `other`), così le ore scoperte compaiono nel cruscotto delle supplenze; un
permesso breve vuole le ore del giorno e i minuti, e crea anche i minuti dovuti (`owed`) nella
banca delle ore. L'avviso di malattia e l'adesione a uno sciopero non si approvano: si
comunicano, e creano subito l'assenza (stato `recorded`); se errati, l'amministrazione annulla
l'assenza con il motivo. La malattia porta al più il numero di protocollo del certificato
telematico, mai un motivo o una diagnosi (anche per la L. 104 non si scrive il motivo). Il tipo
della domanda e i dettagli restano al richiedente e a chi decide: in `audit_log` vanno solo
date, stato e numero di protocollo. L'adesione allo sciopero si collega alla circolare della
voce 19 (`communicationId`, una circolare pubblicata che chiede l'adesione a uno sciopero e che
il richiedente ha ricevuto) senza scrivere in `communication_adhesions`: la risposta alla
circolare è la dichiarazione preventiva e volontaria, la domanda è l'assenza effettiva del
giorno; sono due fatti diversi e restano separati. I limiti sono parametri del dominio
(`DEFAULT_STAFF_LEAVE_RULES`).

**Perché.** La Segreteria Digitale di Spaggiari raccoglie le istanze del personale con
protocollazione automatica e iter di approvazione; collegarle alle assenze del personale evita
di trascrivere le ferie approvate per organizzare le supplenze.

**Da verificare.** CCNL scuola 2006-09 artt. 13 (ferie: 32 giorni, 30 nei primi tre anni, più
4 di festività soppresse; per i docenti nei periodi di lezione fino a 6 giorni subordinati alla
sostituzione senza oneri), 15 (permessi retribuiti: 3 giorni per motivi personali o familiari,
8 per esami, 3 per lutto, 15 per matrimonio) e 16 (permessi brevi: fino a metà dell'orario
giornaliero e comunque due ore, nel limite dell'orario settimanale per anno, recupero entro i
due mesi successivi), come confermati dal CCNL 2019-21; L. 104/1992, art. 33, c. 3 (tre giorni
al mese, frazionabili a ore); conteggio delle ferie in giorni lavorativi su sei giorni; il
preavviso (oggi 0 giorni) e chi concede le ferie del personale ATA (il dirigente sentito il
DSGA, secondo il CCNL e il piano delle attività: qui decide il DSGA); la comunicazione
dell'assenza per malattia entro l'inizio dell'orario del giorno (art. 17, c. 10) e il
certificato telematico (art. 55-septies del D.Lgs. 165/2001).

## 2026-10-21: albo online e Amministrazione trasparente con pagine pubbliche senza accesso

**Decisione.** Un atto dell'albo (`public_notices`) prende il numero progressivo dell'anno solare
con lo stesso meccanismo del protocollo: `pg_advisory_xact_lock` per scuola e anno, indice unico e
trigger che accetta solo il successivo. Il periodo di pubblicazione parte da oggi o da una data
futura e dura i giorni indicati o quelli predefiniti per tipo (`DEFAULT_PUBLICATION_DAYS`, 15 per
ogni tipo); lo stato «in pubblicazione» / «archivio storico» si calcola dalle date rispetto a oggi
(Europe/Rome), senza job. Un atto non si modifica: lo annulla con motivo chi risponde della
pubblicazione (capacità `albo.cancel`: dirigente e DSGA) e l'annullamento resta visibile sull'albo
con data e motivo; pubblicano la segreteria e la presidenza (`albo.publish`). Il documento ha
l'impronta SHA-256 dichiarata alla pubblicazione: un solo allegato `public_notice` con quella
impronta, mai ritirato (controllo nell'API e trigger su `attachments`). Amministrazione
trasparente è un albero di sezioni configurabile per scuola (`transparency_sections`), con un
predefinito nel dominio caricato da `POST /transparency/sections/defaults`; i contenuti
(`transparency_items`) non si modificano: uno nuovo sostituisce il vecchio o lo si ritira. Le
pagine pubbliche (`GET /public/schools/:ministryCode/notices?view=current|archive`,
`/transparency`, `/files/:id`) non chiedono sessione: la scuola si trova dal codice meccanografico
con la funzione `registro_public_school` (SECURITY DEFINER, restituisce solo id e nome per il
codice esatto, eseguibile solo da `registro_app`), poi si legge dentro `withTenant` e si espongono
solo i campi dell'atto, mai chi l'ha pubblicato. Il documento di un atto si scarica in pubblico
solo durante la pubblicazione: in archivio e da annullato resta l'elenco, non il file; i file di
un contenuto sostituito o ritirato non sono più pubblici. Chi pubblica deve oscurare nei
documenti i dati personali non necessari (Garante, Linee guida in materia di trattamento di dati
personali per finalità di pubblicità e trasparenza sul web, provvedimento n. 243 del 15 maggio
2014): il registro non lo può verificare e lo scrive nella descrizione della capacità. Le letture
pubbliche non finiscono in `audit_log`, che vuole un autore.

**Perché.** La Segreteria Digitale di Spaggiari pubblica all'albo con numero, periodo e archivio
storico e gestisce Amministrazione trasparente per sezioni: sono obblighi di ogni scuola, e le
pagine devono essere leggibili da chiunque senza credenziali, senza aprire un varco verso gli
altri dati della scuola o verso altre scuole.

**Da verificare.** L. 69/2009, art. 32 (pubblicità legale sull'albo online) e la durata di 15
giorni come regola generale (art. 124 del D.Lgs. 267/2000 per gli enti locali, regolamenti delle
scuole; bandi, graduatorie e contratti possono seguire termini propri del D.Lgs. 36/2023); Linee
guida AgID sulla pubblicità legale dei documenti sui siti informatici; le sezioni predefinite
vanno confrontate con l'allegato A del D.Lgs. 33/2013 come modificato dal D.Lgs. 97/2016 e con la
delibera ANAC n. 430/2016 per le istituzioni scolastiche; durata della pubblicazione dei dati di
Amministrazione trasparente (art. 8, c. 3: cinque anni) e archiviazione dopo la scadenza.

## 2026-10-21: protocollo informatico con titolario e registro giornaliero

**Decisione.** Il registro di protocollo (`protocol_entries`) ha un numero progressivo per scuola e
per anno solare (Europe/Rome), preso con `registerProtocolEntry(tx, ctx, …)`
(`apps/api/src/protocol/register.ts`) sotto `pg_advisory_xact_lock` per scuola e anno, come
circolari e delibere; l'ora si legge dopo il lock, così i numeri seguono l'ora di registrazione. La
base dati lo garantisce di nuovo: indice unico (scuola, anno, numero), un trigger che accetta solo il
successivo del massimo e un `CHECK` sull'anno dell'ora di registrazione. La funzione non controlla
chi registra: l'endpoint vuole la capacità `protocol.register` (segreteria, DSGA, assistenti
amministrativi, presidenza); le domande del personale (voce 24) la chiameranno nella loro
transazione. Una registrazione non si modifica: `registro_app` può aggiornare solo i campi
dell'annullamento, che vuole motivo e riferimento dell'autorizzazione (`cancellation_authorization`)
e la capacità `protocol.cancel` (dirigente e DSGA); il numero annullato resta occupato e il registro
giornaliero lo riporta. L'impronta SHA-256 del documento si fissa alla registrazione: presa da un
allegato già nel registro (che chi registra può leggere) o dichiarata; un file allegato alla
registrazione (tipo di proprietario `protocol_entry`) deve avere quell'impronta e non si ritira
(controllo nell'API e trigger su `attachments`). Il titolario è un dato della scuola
(`protocol_classes`, codici come «I.3» con la voce superiore), con un predefinito nel dominio
(`DEFAULT_TITOLARIO`) che il responsabile carica con `POST /protocol/classes/defaults`; le voci si
ritirano, non si modificano. Il registro giornaliero (`GET /protocol/daily-register?date=`) esce in
JSON o in CSV (`toCsv`), con l'impronta SHA-256 del CSV nel JSON e nell'intestazione
`x-register-sha256`; la lettura finisce in `audit_log`. Una registrazione può citare una
circolare pubblicata.

**Perché.** La Segreteria Digitale di Spaggiari protocolla in entrata e in uscita con titolario,
impronta del documento e registro giornaliero: è il minimo perché il protocollo valga come atto. Un
numero preso nella stessa transazione dell'atto (circolare, domanda) non lascia buchi se l'atto
fallisce.

**Da verificare.** DPR 445/2000, art. 53 (elementi obbligatori, impronta, non modificabilità), art. 54
(annullamento autorizzato dal responsabile, con gli estremi dell'autorizzazione), art. 57 (numero
progressivo di almeno sette cifre, rinnovato ogni anno solare) e art. 61 (responsabile del servizio:
qui dirigente e DSGA); DPCM 3 dicembre 2013 (regole tecniche del protocollo), art. 7 c. 5 (registro
giornaliero inviato in conservazione entro la giornata lavorativa successiva) e quanto ne hanno
sostituito le Linee guida AgID sul documento informatico (2021); il titolario predefinito è
ispirato al piano di classificazione per le istituzioni scolastiche e va confrontato con quello
adottato dalla scuola.

## 2026-10-21: delibere numerate degli organi collegiali e atti che autorizzano

**Decisione.** Una delibera (`deliberations`) è di un organo, su un punto dell'ordine del giorno di
una sua riunione, e la registra chi presiede o il segretario (o l'amministrazione). Il numero legale
si calcola dalle presenze della riunione (`meeting_attendance`: convocati = componenti in carica,
presenti = `present`) con una regola per tipo di organo (`DEFAULT_QUORUM_RULES`: metà più uno, cioè
`floor(n/2) + 1`, per tutti; `all` disponibile per un collegio perfetto); componenti e presenti
restano scritti nella delibera. L'esito lo calcola il dominio: maggioranza dei voti validamente
espressi, astenuti esclusi; a parità prevale il voto del presidente (`DEFAULT_TIE_RULE`), che va
indicato; presidente astenuto o tutti astenuti → respinta. Rifiutata senza numero legale, con più
votanti che presenti o senza voti; la base dati controlla di nuovo voti ed esito. Il numero è
progressivo per organo, e quindi per anno perché un organo è di un anno, con lo stesso meccanismo
delle circolari (`pg_advisory_xact_lock` per organo + indice unico), assegnato alla registrazione;
una delibera annullata tiene il numero. Gli atti autorizzati sono in `deliberation_links` (tipo +
id), scritti con l'atto: l'adozione di un libro (`textbook_adoptions.decision_deliberation_id`,
aggiunto, il riferimento testuale resta e si ricava dalla delibera se manca) vuole una delibera
approvata del collegio; la giustificazione accettata in deroga e il permesso permanente in deroga
possono citare una delibera approvata del collegio (facoltativa, per non rompere i client; solo se
`countsAsDerogation`); i limiti delle verifiche si cambiano con `POST /school/assessment-limits`
(presidenza) citando una delibera approvata del collegio o del consiglio d'istituto, con il valore
precedente in `audit_log`. Il verbale bozza riporta le delibere sotto il loro punto. Il registro
delle delibere del collegio, del consiglio d'istituto e della giunta lo legge il personale; quello
degli altri organi i componenti e l'amministrazione.

**Perché.** ClasseViva e la Segreteria Digitale tengono il registro delle delibere numerato con
l'esito e lo citano negli atti: qui serve a rendere controllabile chi ha autorizzato una deroga,
un libro o un limite. Il numero legale e la parità sono regole di legge che il dominio calcola, non
che la persona dichiara.

**Da verificare.** D.Lgs. 297/1994, art. 37, c. 2-3 (validità con la metà più uno dei componenti in
carica; maggioranza assoluta dei voti validamente espressi; parità → prevale il voto del
presidente) e artt. 7, 8 (collegio dei docenti, consiglio d'istituto): se «metà più uno» con un
numero dispari di componenti vada arrotondato per eccesso (oggi `floor(n/2) + 1`), se gli astenuti
vadano esclusi dai voti espressi anche per il consiglio d'istituto secondo il regolamento della
scuola, e se il consiglio di classe in sede di scrutinio richieda tutti i componenti (`all`). DPR
122/2009, art. 14, c. 7 per le deroghe del collegio.

## 2026-10-21: ciclo di PEI, PDP e PFI (GLO, approvazione, firma della famiglia, scadenze)

**Decisione.** Il PFI è un terzo tipo di `student_plans` (`pfi` in fondo a `STUDENT_PLAN_KINDS`):
versioni, sezioni del modello, accesso e lettura registrata sono gli stessi del PEI e del PDP; in
più lo studente legge il proprio PFI (è condiviso con lui), mai un PEI o un PDP. È ammesso solo per
chi, nell'anno, è in una classe di un indirizzo con `courses.vocational`: il parametro sta
nell'indirizzo e non nella scuola, perché un istituto di istruzione superiore ha spesso licei,
tecnici e professionali insieme. Il tutor è una tabella `pfi_tutors` (nomina della presidenza, tra i
docenti della classe, una alla volta, si annulla). Il GLO riusa gli organi collegiali: un tipo
`glo` con `student_id`, componenti di diritto i docenti della classe e i genitori (non esclusi), gli
specialisti nominati con il solo nome; convocazione, presenze e verbale in versioni sono quelli di
`apps/api/src/bodies/`. Non compare nell'elenco degli organi per chi non è dell'amministrazione e
ogni lettura delle sue riunioni finisce in `audit_log`, come il PEI. L'approvazione è una tabella a
parte (`student_plan_approvals`, una per versione, si annulla), non colonne di `student_plans`, che
resta senza UPDATE: la registra chi presiede la riunione indicata (GLO per il PEI, consiglio della
classe per PDP e PFI), o senza riunione il presidente del GLO o l'amministrazione per il PEI, il
coordinatore o la presidenza per gli altri; si approva solo l'ultima versione dell'anno. La firma
della famiglia (`student_plan_signatures`) è una per persona e versione, solo su una versione
approvata. In vigore è l'ultima versione approvata; per compatibilità, un tipo senza alcuna versione
approvata (tutti i piani scritti prima di oggi) tiene l'ultima versione, con `approved: false`
nella risposta delle misure. Le scadenze sono date MM-DD della scuola (`schools.*_due_on`, vuoto =
`DEFAULT_PLAN_DEADLINES`): PEI 31/10, verifica intermedia 31/3, verifica finale 30/6; PDP 30/11;
PFI 31/1 del primo anno e revisione finale 30/6 di ogni anno. Una scadenza è rispettata da
un'approvazione della fase corrispondente; l'elenco `GET /plan-deadlines` (capacità
`plans.deadlines`: presidenza tutto, referente inclusione solo PEI e PDP) dà studente, classe, tipo,
fase, scadenza e stato, mai il contenuto, ed è registrato. Deve un PEI chi ne ha una versione
(nell'anno o prima) o un GLO nell'anno; un PDP chi ne ha una versione.
**Perché.** È il ciclo che la Segreteria Digitale e ClasseViva coprono per l'inclusione (GLO con
verbale, approvazione, firma della famiglia, scadenzario) senza un secondo modello di documento né
di organo; tabelle di soli inserimenti tengono gli atti intatti.
**Da verificare.** Le date di legge: approvazione del PEI entro il 31 ottobre, verifica intermedia
(nessuna data fissa: 31 marzo è una scelta) e finale entro il 30 giugno (D.I. 182/2020, art. 15-16,
come modificato dal D.I. 153/2023); il PDP «entro il primo trimestre» (Linee guida DSA allegate al
DM 12 luglio 2011, § 3.1: 30 novembre è un'interpretazione); il PFI entro il 31 gennaio del primo
anno e il suo aggiornamento annuale (DM 92/2018, art. 3; D.Lgs. 61/2017, art. 5); le sezioni del
PFI (non esiste un modello nazionale); se la firma del PEI spetti a tutti i componenti del GLO e
quella del PDP anche al DS e ai docenti; se lo studente maggiorenne firmi il proprio PEI o PDP.

## 2026-10-21: circolari numerate con firma del DS, presa visione con scadenza e adesioni

**Decisione.** Le circolari allargano `communications` invece di una tabella nuova: colonne
additive per lo stato (bozza → pubblicata), il numero e l'anno, chi firma e quando, la scadenza
della presa visione, l'adesione richiesta e il plesso; una tabella `communication_adhesions` per le
risposte (solo aggiunte, vale l'ultima; vincolo che la lega a `communication_recipients`, così
risponde solo un destinatario). `consent_forms` resta per i moduli delle famiglie: un'adesione allo
sciopero non è un consenso, ha risposte fisse per tipo e riguarda il personale. La segreteria, il
DSGA e la presidenza (`circulars.draft`) preparano la bozza, il DS o chi agisce per lui
(`circulars.sign`: DS, vicario, collaboratore) firma e pubblica: solo allora si assegna il numero
e si risolvono i destinatari. Il numero è il successivo dell'anno, letto e scritto nella
transazione di pubblicazione sotto un `pg_advisory_xact_lock` per anno scolastico, con indice
unico `(school_id, school_year_id, number)` come rete: niente buchi (un rollback non consuma il
numero) né doppioni (test con quattro firme simultanee). Una bozza non si modifica: si scarta con
motivo e se ne scrive un'altra; un trigger rifiuta una seconda pubblicazione e i destinatari di una
bozza. Le comunicazioni già esistenti restano valide senza numero; `POST /communications` resta per
gli avvisi non numerati. Destinatari per plesso: docenti, famiglie e/o studenti delle classi del
plesso nell'anno in corso. La firma è l'atto di pubblicazione del DS registrato con nome e ora
(firma autografa sostituita a mezzo stampa, D.Lgs. 39/1993, art. 3); la firma digitale di un PDF
allegato è fuori da questa voce.
**Perché.** È ciò che fanno ClasseViva e la Segreteria Digitale (bacheca con numero, presa visione
e adesione allo sciopero) senza duplicare destinatari, prese visione, allegati e notifiche, che le
comunicazioni hanno già.
**Da verificare.** L'obbligo e i tempi della comunicazione dello sciopero (L. 146/1990 e Accordo
nazionale 2 dicembre 2020 sui servizi pubblici essenziali del comparto istruzione, art. 3:
dichiarazione «entro il quarto giorno dall'invio», oggi `DEFAULT_STRIKE_DECLARATION_DAYS`, e
comunicazione alle famiglie entro cinque giorni prima dello sciopero); il termine di 48 ore per
l'assemblea sindacale (CCNL istruzione e ricerca); se il collaboratore del DS possa firmare per
delega (D.Lgs. 165/2001, art. 25, c. 5); la conservazione delle circolari e delle prese visione
(massimario di scarto delle istituzioni scolastiche, DPR 445/2000 e linee guida AgID sulla
formazione e conservazione dei documenti informatici) e se la numerazione debba coincidere con il
protocollo informatico.

## 2026-10-21: ruoli del personale e capacità

**Decisione.** Nuovi ruoli in fondo a `ROLES` (e all'enum `role`): collaboratore del DS, DSGA,
assistente amministrativo dell'area didattica e dell'area del personale, assistente tecnico,
collaboratore scolastico, animatore digitale, referenti di Educazione civica, inclusione e PCTO.
L'API controlla capacità (`packages/domain/src/permissions.ts`), non nomi di ruolo: `ADMIN_ROLES`,
`STAFF_ROLES`, `PRESIDENZA_ROLES` derivano da lì, e le assenze del personale e la banca delle ore
passano a `STAFF_ADMIN_ROLES` (`staff.admin`). Il collaboratore del DS ha ciò che ha il
vicepreside; il DSGA ha entrambe le aree; l'area didattica gestisce studenti, iscrizioni ed esiti
ma non il personale; l'area del personale gestisce assenze e banca delle ore ma non legge gli
studenti. Assistente tecnico, collaboratore scolastico e animatore digitale sono personale
(password ammessa) senza dati degli studenti. Il referente di Educazione civica vede il monte ore
di ogni classe (solo totali e docenti, nessuno studente); per i referenti PCTO e inclusione la
vista dedicata resta da fare. `GET /me/permissions` dice alla webapp cosa mostrare.
**Perché.** Minimo privilegio (GDPR, art. 25 e 32): chi non ne ha bisogno per il proprio lavoro
non vede voti, assenze o piani degli studenti; un ruolo nuovo non obbliga a rivedere ogni modulo.
**Da verificare.** I profili ATA e le loro mansioni nel CCNL istruzione e ricerca 2019-21
(tabella dei profili, area A collaboratore scolastico, area B assistente amministrativo e
tecnico, area D DSGA) e se l'assistente tecnico debba vedere dati della classe in laboratorio;
l'organizzazione degli uffici (DPR 275/1999) e la delega dei collaboratori del DS (D.Lgs.
165/2001, art. 25, c. 5; L. 107/2015, c. 83); le funzioni del referente di Educazione civica
(L. 92/2019 e linee guida) e se debba vedere anche le ore di orientamento.

## 2026-10-21: certificazione delle competenze con modello configurabile

**Decisione.** Il modello (assi, competenze, livelli) è un dato della scuola (`competence_models`):
si crea dal default del dominio (`DM_9_2010_MODEL`: asse dei linguaggi, matematico,
scientifico-tecnologico, storico-sociale; livelli base, intermedio, avanzato e «livello base non
raggiunto» con motivazione; rilascio alla fine del secondo anno) o con una definizione propria,
controllata. Il consiglio di classe decide i livelli (li registra chi presiede), il dirigente
rilascia il certificato una volta; la famiglia lo vede solo rilasciato. Un certificato valido per
studente e anno.
**Perché.** Il modello ministeriale è cambiato più volte e potrebbe cambiare ancora: tenerlo nel
codice obbligherebbe a un rilascio per ogni nota.
**Da verificare.** Che il modello vigente per l'obbligo di istruzione sia ancora quello del DM
9/2010 (e del DM 139/2007 per gli assi), con le formule esatte delle competenze e dei livelli, e
che si rilasci anche a chi lascia la scuola a 16 anni prima della fine del biennio: qui il default
è una trascrizione da confrontare con il modello ufficiale.

## 2026-10-21: adozioni dei libri di testo proposte dai docenti, decise dal collegio

**Decisione.** `textbook_adoptions` per l'anno d'uso, il livello e la sezione (le classi
dell'anno dopo spesso non esistono ancora quando si adotta), con l'indirizzo se serve. L'ISBN si
controlla con la cifra di controllo e si salva come ISBN-13. Propone un docente che insegna la
materia (o la segreteria); la presidenza registra la decisione del collegio (approvata o respinta)
con la data e il riferimento della delibera, una volta (trigger). L'elenco approvato di una classe
lo vedono anche famiglie e studenti, con il costo dei libri obbligatori.
**Perché.** Le adozioni passano dal collegio ogni maggio e l'elenco va pubblicato: tenerle in un
foglio di calcolo obbliga a ricopiarle.
**Da verificare.** I tetti di spesa per anno di corso (DM 43/2012 e note annuali) e il limite al
cambio dei testi: oggi c'è solo la funzione `booksCost` con un tetto passato come parametro, non un
tetto per scuola; il riferimento della delibera diventerà un collegamento alla delibera numerata
con la voce sul collegio.

## 2026-10-21: prenotazione di aule e risorse con sovrapposizioni rifiutate dal database

**Decisione.** Le risorse (`resources`) le crea l'amministrazione, le prenota il personale
(`resource_bookings`, [inizio, fine) con scopo ed eventualmente la classe). La regola «niente
sovrapposizioni» è un exclusion constraint (`EXCLUDE USING gist` su scuola, risorsa e intervallo,
solo per le prenotazioni non annullate), con l'estensione `btree_gist` (affidabile: la crea il
proprietario dello schema). Due richieste contemporanee non possono passare entrambe: il database
ne rifiuta una con l'errore `23P01`, che l'API rende come 409 `overlaps`. Annulla chi ha prenotato
o l'amministrazione.
**Perché.** Un controllo nell'applicazione tra lettura e scrittura lascia passare le prenotazioni
concorrenti; il vincolo no.
**Da valutare.** Prenotazioni ricorrenti (ogni martedì), approvazione per alcune risorse,
collegamento con l'orario (laboratori già occupati da lezioni).

## 2026-10-21: statistiche e allarmi calcolati, senza dati particolari

**Decisione.** Nessuna tabella: le statistiche si calcolano dagli atti. Per una classe (ai suoi
docenti e all'amministrazione): assenze di ogni studente rispetto al limite della validità,
distribuzione dei voti per materia nel periodo, segnali di rischio di dispersione. Per la scuola
(solo dirigente e vicepreside): riepilogo per classe e ore dell'orario non firmate per docente
(nei giorni di lezione del calendario, al massimo 62 giorni). Il rischio di dispersione è un elenco
di segnali (assenze oltre il 15% del monte ore, media in calo di almeno un punto, almeno tre note
disciplinari, almeno tre materie insufficienti) e un livello (attenzione con un segnale, alto con
due): un aiuto al consiglio, non un giudizio, e non usa mai dati sanitari, religione, PEI o PDP.
**Perché.** I dati ci sono già nel registro: chi deve intervenire li vede prima del primo
scrutinio.
**Da valutare.** Soglie per scuola dall'API (oggi i default di `DEFAULT_RISK_THRESHOLDS`), una
valutazione d'impatto (GDPR, art. 35) prima di usare il rischio di dispersione su larga scala.

## 2026-10-21: segreteria: storico delle iscrizioni, passaggio d'anno, importazioni CSV

**Decisione.** Le iscrizioni non si cancellano: finiscono con data e motivo (trasferimento con la
scuola di destinazione, ritiro, cambio di classe, fine anno), e un cambio di classe a metà anno
apre una nuova iscrizione dal giorno indicato. Tutto ciò che conta studenti (appello, validità,
scrutini, statistiche) usa già le date delle iscrizioni, quindi rispetta lo storico. Il passaggio
al nuovo anno ha un'anteprima (`POST school-years/:id/rollover/preview`) e una conferma che crea
anno, classi e iscrizioni in una transazione: dagli esiti dello scrutinio finale (o di settembre)
gli ammessi vanno alla classe successiva della stessa sezione, i non ammessi e chi non ha la
validità ripetono, le quinte escono; con studenti senza esito la conferma è rifiutata. Le
cattedre e l'orario non si copiano. Importazioni CSV di studenti (anche con la classe), tutori e
docenti con anteprima riga per riga e applicazione tutto o niente; le righe già presenti (codice
fiscale, email, tutela) si saltano. Esportazione CSV degli studenti per anno, registrata in
`audit_log`.
**Perché.** La segreteria di una scuola nuova parte da un file; a settembre il passaggio d'anno a
mano è la settimana peggiore dell'anno.
**Da verificare.** Il ritiro entro il 15 marzo e i suoi effetti sulla validità (C.M. 20/2011): qui
il ritiro è solo una data e un motivo. Gli studenti con giudizio sospeso senza esito di settembre
bloccano il passaggio: la scuola può volerli spostare dopo.

## 2026-10-21: organi collegiali, convocazioni, presenze, verbali e rappresentanti eletti

**Decisione.** Un solo modello per consigli di classe, collegio dei docenti, dipartimenti,
consiglio d'istituto, giunta, organo di garanzia e commissioni (`collegial_bodies`). I componenti
di diritto non si copiano: il consiglio di classe sono i docenti della classe (presiede il
coordinatore) e i rappresentanti eletti della classe; il collegio sono tutti i docenti; gli altri
organi hanno i componenti nominati dall'amministrazione (`body_members`, con presidente e
segretario). Convoca chi presiede (o l'amministrazione), con l'ordine del giorno e il preavviso
della scuola (`convocation_notice_days`), oppure prima con il motivo dell'urgenza; i convocati si
fissano alla convocazione (`meeting_attendance`) e ricevono una comunicazione. Presenze e verbale
li registrano presidente o segretario; il verbale ha versioni, la prima può essere una bozza dai
dati; approvata l'ultima, presenze e verbale non cambiano più. Leggono la riunione i convocati e
l'amministrazione. Le elezioni dei rappresentanti si registrano come risultati (candidati e voti):
gli eletti li decide il dominio, con il sorteggio indicato dalla scuola in caso di parità
sull'ultimo seggio.
**Perché.** Gli altri registri gestiscono i verbali come file caricati: qui la riunione, chi c'era
e cosa si è deciso restano dati.
**Da verificare.** Preavviso minimo e modalità di convocazione sono nel regolamento d'istituto
(D.Lgs. 297/1994, artt. 5-10 e 37); numero di rappresentanti e criteri di parità (O.M. 215/1991):
qui il numero di seggi lo indica la scuola. Le delibere numerate con il voto e il numero legale
arrivano con la voce sul collegio e le delibere.

## 2026-10-21: documenti del docente e del consiglio di classe, in versioni con stato

**Decisione.** `school_documents` per una cattedra (piano di lavoro, programma svolto, relazione
finale; uno per tipo e cattedra) o per una quinta (documento del 15 maggio; uno per classe), con
il testo in `document_versions` (solo aggiunta). Stato: bozza → consegnato → approvato, oppure
restituito in bozza con il motivo; approvato è definitivo (trigger). Il programma svolto nasce
dagli argomenti delle lezioni firmate dal docente in quella classe e materia, mese per mese, e si
corregge prima di consegnarlo. Scrive il docente della cattedra, approva la presidenza; il
documento del 15 maggio lo scrive il coordinatore e lo approva chi presiede il consiglio. Leggono
i docenti della classe; approvati, programma svolto e documento del 15 maggio li leggono anche
famiglie e studenti della classe. Si possono allegare file (`school_document`).
**Perché.** Oggi questi documenti girano per email e chiavette: non si sa quale sia la versione
consegnata né chi l'ha approvata.
**Da verificare.** I contenuti del documento del 15 maggio li elenca l'ordinanza annuale sugli
esami di Stato (D.Lgs. 62/2017, art. 17, c. 1): i titoli di `MAY_15_SECTIONS` vanno confrontati
con l'ordinanza dell'anno; la sua pubblicazione all'albo arriverà con la voce sull'albo online.

## 2026-10-21: allegati con storage astratto, tipo vero del file e permessi dell'atto

**Decisione.** Un'interfaccia `FileStorage` (`apps/api/src/storage/storage.ts`) con due driver: una
cartella locale per lo sviluppo e un object store S3-compatibile per la produzione, con richieste
path-style firmate SigV4 senza SDK (solo `PUT` con `If-None-Match: *` e `GET`: niente si
sovrascrive né si cancella). La configurazione è validata all'avvio: con `STORAGE_DRIVER=s3`
servono tutte le variabili S3. Il file arriva come byte grezzi (tipo «application/octet-stream»), con un limite di
dimensione applicato da Fastify (413) e dal dominio; il tipo si legge dai primi byte, il nome si
pulisce e serve solo da mostrare: la chiave è `<scuola>/<id dell'allegato>`, controllata da una
`CHECK` e dal driver. Chi può leggere o allegare è chi può leggere o modificare l'atto
(`apps/api/src/attachments/owner-access.ts`); ogni download lascia una riga in `audit_log`; il
file si scarica con `nosniff` e `Content-Disposition: attachment`.
**Perché.** Gli allegati sono la via più comune per far uscire dati personali o far entrare file
pericolosi: tipo, percorso e permessi non devono dipendere da ciò che manda il client.
**Da valutare.** Fornitore S3 in UE (voce in `docs/gaps.md`), antivirus (ClamAV) prima di rendere
scaricabile un file, tipi ammessi per scuola, conservazione degli allegati dei PEI con il DPO.

## 2026-10-21: notifiche come outbox nella stessa transazione, consegna rinviata a un worker

**Decisione.** Ogni atto da notificare (voto visibile alla famiglia, evento di presenza, nota
visibile, comunicazione, prenotazione di un colloquio, modulo da firmare, messaggio) scrive nella
stessa transazione le righe di `notification_outbox`: una per persona e canale, secondo le sue
preferenze (subito, nel riepilogo giornaliero, niente; default push subito ed email nel
riepilogo), mai per l'autore. Per la famiglia valgono le regole della tutela (`familyOf`: genitori
non esclusi, come deciso per i maggiorenni, e lo studente maggiorenne). L'outbox porta il tipo e
l'id dell'atto, non il testo: il worker lo leggerà con le regole dell'API, così un atto annullato
o un permesso cambiato non escono in una notifica vecchia. L'invio vero (email, push, riepilogo)
non c'è ancora.
**Perché.** Una notifica scritta fuori dalla transazione si perde o parte per un atto mai salvato.
**Scartate.** Inviare dall'API durante la richiesta (lenta e fragile); pg-boss subito (serve con
il worker, voce in `docs/gaps.md`).

## 2026-10-21: messaggi tra scuola e famiglia, non in tempo reale

**Decisione.** Una conversazione (`conversations`) riguarda sempre uno studente e ha sempre un solo
membro del personale: un docente della classe dello studente o l'amministrazione. Le famiglie non
si scrivono tra loro (una famiglia non può essere il «personale» di una conversazione). Leggono e
scrivono il membro del personale e la famiglia secondo le regole della tutela (genitori non
esclusi, studente maggiorenne); chiunque altro riceve 404. I messaggi non si modificano; la presa
visione è per lettore, una volta. Si scrive solo nei giorni e nelle ore decisi dalla presidenza
(default lunedì–venerdì 8–19). Un messaggio si può segnalare: da allora la presidenza legge la
conversazione (non vi scrive) e registra l'esito una volta. Il testo non va mai in `audit_log`.
**Perché.** Il canale deve essere tracciabile e con orari, non una chat privata.
**Da verificare.** Le fasce orarie del diritto alla disconnessione si decidono nella contrattazione
d'istituto (CCNL scuola 2019-21, art. 30, c. 9, lett. c8): il default è da sostituire con quello
della scuola. Conservazione dei messaggi da concordare con il DPO.

## 2026-10-21: assenze del personale, ore scoperte e cruscotto delle supplenze

**Decisione.** Le assenze del personale (`staff_absences`) le registra l'amministrazione, per giorni
o per alcune ore di un giorno; il tipo resta fuori dall'audit. Le ore scoperte non si salvano: le
calcola `GET cover/dashboard` (solo dirigente e vicepreside) dall'orario dei docenti assenti quel
giorno, escludendo i giorni senza lezione della classe, le ore di un'uscita approvata, le ore in
compresenza con un collega presente e quelle già coperte. Per ogni ora: i docenti liberi (non
assenti, senza lezione né supplenza in quell'ora), prima chi è «a disposizione»
(`staff_availability`), poi chi deve recuperare ore (`hour_bank_entries`), poi chi ha fatto meno
supplenze nel mese; si segnala chi insegna già nella classe. La scelta (`POST cover/assign`) crea
la supplenza autorizzata di prima con gli stessi controlli (`insertSubstitution`) e, se recupera
ore, il movimento della banca delle ore, nella stessa transazione. Nel cruscotto del docente le
supplenze del giorno compaiono tra le ore da firmare (`basis: 'substitution'`) e le ore in cui è
assente spariscono.
**Perché.** La vicepresidenza ogni mattina rifà a mano lo stesso incrocio tra orario, assenze e
disponibilità.
**Da verificare.** Recupero dei permessi brevi entro i due mesi successivi (CCNL scuola, art. 16
del 2007, confermato dal CCNL 2019-21): la scadenza non è controllata. Ordine dei candidati e ore
eccedenti retribuite (la scuola può avere criteri diversi deliberati in contrattazione).

## 2026-10-21: uscite didattiche e viaggi d'istruzione

**Decisione.** `field_trips` per un giorno (anche alcune ore) o più giorni, per una o più classi:
alla creazione i loro iscritti diventano partecipanti (si tolgono o si aggiungono fino
all'approvazione). L'autorizzazione delle famiglie è un modulo della voce consensi
(`POST field-trips/:id/authorisation`, una volta). La presidenza approva solo con almeno un
partecipante autorizzato e accompagnatori sufficienti per gli autorizzati (`students_per_companion`,
default 15). Approvata, l'uscita ha effetto senza righe copiate: nell'appello e nella lista di
evacuazione i partecipanti sono fuori classe ma presenti (`field_trip`), un'assenza oraria in
quelle ore è rifiutata, e nel cruscotto le ore della classe in quelle ore non vanno firmate (il
giorno intero va in `classesWithoutLessons`). Chi non partecipa resta a scuola con la classe:
l'appello lo conta come sempre.
**Perché.** Un'uscita tocca presenze, firme e autorizzazioni insieme; con una sola fonte non si
contraddicono.
**Da verificare.** Il rapporto di un accompagnatore ogni 15 studenti (C.M. 291/1992, richiamata
dalle note successive) e l'accompagnatore in più per gli studenti con disabilità: qui solo il
parametro della scuola. Le ore svolte dagli accompagnatori fuori orario e il loro compenso non
sono modellati.

## 2026-10-21: moduli e consensi con risposta, versione e stato per classe

**Decisione.** Un modulo (`consent_forms`) è un testo in una versione, mai modificato: una
correzione è una nuova versione che ritira la precedente, e le risposte valgono per la versione a
cui sono state date. Alla pubblicazione i destinatari diventano richieste per studente
(`consent_requests`, con la classe di quel giorno); risponde un genitore o tutore non escluso per
il minorenne, lo studente stesso se maggiorenne. Una risposta valida per richiesta; la revoca del
consenso (GDPR, art. 7, c. 3) è un annullamento, poi si può rispondere di nuovo entro la scadenza.
Con `notify` il modulo crea anche una comunicazione a chi deve rispondere, con `consent_form_id`:
la comunicazione ha la presa visione, il modulo la risposta. Pubblicano l'amministrazione e i
docenti delle classi; lo stato per classe lo vedono loro e l'autore. Il modulo lo usano anche le
uscite didattiche (`publishConsentForm`).
**Perché.** Un'autorizzazione è un atto con un autore e una data, non una spunta di lettura.
**Da verificare.** Se per alcuni moduli serva il consenso di entrambi i genitori (c.c., art. 316 e
337-ter: decisioni di maggiore interesse); qui basta un genitore.

## 2026-10-21: tutori esclusi dal giudice, studenti maggiorenni, deleghe al ritiro

**Decisione.** Un tutore può essere escluso (`guardianships.access_denied`, con il motivo, solo
dall'amministrazione): non è più un tutore per nessuna regola (scheda, colloqui, giustificazioni,
comunicazioni di classe e di scuola, elenco dei figli) e non compare ai docenti. Una regola sola
(`guardianMay` in `packages/domain/src/guardianship.ts`), usata da `relationToStudent` e da tutti
i moduli che toccano i tutori. La maggiore età si calcola dalla data di nascita a ogni richiesta:
nessun job, il cambio avviene da solo il giorno del diciottesimo compleanno. Da allora lo studente
si giustifica da sé; i genitori vedono quello che la scuola ha deciso (`adult_guardian_access`:
tutto, solo le comunicazioni, niente; default tutto) e giustificano solo se la scuola lo consente
(default no). Le deleghe al ritiro (`pickup_delegations`) le danno i genitori di un minorenne, le
vedono il personale della classe e i genitori; il numero del documento non va nell'audit.
**Perché.** Un genitore escluso dal giudice che riceve le circolari o vede i voti è un incidente
grave; il cambio a 18 anni non deve dipendere da qualcuno che se ne ricordi.
**Da verificare.** Cosa possono vedere i genitori di uno studente maggiorenne senza il suo
consenso (GDPR e indicazioni del Garante per la scuola; DPR 249/1998 per le giustificazioni):
qui è una scelta della scuola, con default «tutto» da confermare. La maggiore età di chi è nato
il 29 febbraio (qui il 1° marzo negli anni non bisestili).

## 2026-10-21: corsi di recupero, sportelli e potenziamento collegati alle carenze

**Decisione.** `support_courses` (recupero, sportello, potenziamento) li crea l'amministrazione e li
tiene un docente, l'unico che ne scrive il registro: incontri con la presenza di ogni iscritto,
esito per studente (recuperato, in parte, non recuperato) scritto una volta. Un'iscrizione può
indicare la carenza dello scrutinio finale per cui si fa il corso, della stessa materia;
`GET support-courses/:id/candidates` elenca gli studenti con una carenza nella materia non ancora
iscritti. La famiglia e lo studente vedono i propri corsi con la frequenza e l'esito. L'esito del
corso non sostituisce la prova di verifica del recupero (`recovery_results`), che resta l'atto per
lo scrutinio di settembre.
**Perché.** I corsi di recupero sono obbligatori per le carenze (O.M. 92/2007): la scuola deve
poter dire chi li ha frequentati e con quale esito.
**Da valutare.** Prenotazione degli sportelli da parte degli studenti, comunicazione formale alla
famiglia che non si avvale del corso (O.M. 92/2007, art. 7).

## 2026-10-21: esiti dello scrutinio finale, carenze, settembre, pagella, verbale, coordinatore

**Decisione.** Nello scrutinio finale ogni studente ha un esito deciso dal consiglio
(`scrutiny_students.outcome`): ammesso, non ammesso (con motivazione), giudizio sospeso (con le
carenze: tutte le materie insufficienti) o anno non valido (solo se le assenze, deroghe comprese,
superano il limite, e allora è l'unico esito). Il dominio propone l'esito dai voti
(`proposeOutcome`) e rifiuta le decisioni che li contraddicono (`checkOutcome`), non decide al
posto del consiglio. Lo scrutinio finale non si chiude senza esiti; il credito va solo agli
ammessi; per il giudizio sospeso arriva a settembre (`deferred_outcomes`), con la media M
ricalcolata con i voti delle prove di recupero (`recovery_results`). Tabellone
(`GET scrutinies/:id/board`) solo per il consiglio; dati della pagella
(`GET scrutinies/:id/report-cards/:studentId`) a scrutinio chiuso anche per famiglia e studente.
Il verbale è testo in versioni, la prima può essere una bozza dai dati; si approva l'ultima
versione, una volta. Il coordinatore è per classe (`class_groups.coordinator_id`, nominato
dall'amministrazione tra i docenti della classe): per una classe senza nomina vale la regola di
prima (ruolo `class_coordinator` e cattedra nella classe).
**Perché.** Esito, carenze e recupero sono gli atti che le famiglie aspettano e che gli altri
registri gestiscono a parte, a mano.
**Da verificare.** Voto di comportamento 6 → giudizio sospeso con elaborato di cittadinanza, sotto
il 6 non ammissione (L. 150/2024, che modifica il DPR 122/2009 e il D.Lgs. 62/2017): il valore è
il parametro `suspendedBehaviourGrade`; in quinta l'elaborato si discute all'esame e qui non è
modellato. Il numero massimo di insufficienze per la sospensione (`schools.max_debt_subjects`,
default 3) è un criterio del collegio (O.M. 92/2007), non della legge. L'ammissione all'esame con
un'insufficienza motivata (D.Lgs. 62/2017, art. 13, c. 2) qui vale per qualsiasi numero di
insufficienze, purché motivata. La pubblicazione del tabellone alle famiglie (solo «ammesso/non
ammesso», indicazioni del Garante privacy) non c'è.

## 2026-10-21: calendario scolastico, monte ore dai giorni di lezione

**Decisione.** Le festività nazionali le calcola il dominio (`packages/domain/src/calendar.ts`):
date fisse della L. 260/1949 e successive, Pasqua e Lunedì dell'Angelo, 4 ottobre dal 2026. Tutto
il resto lo inserisce la scuola come chiusura (`calendar_closures`): festa del patrono, vacanze
del calendario regionale, chiusure deliberate, sospensioni straordinarie (elezioni, allerta
meteo), per tutta la scuola, un plesso o una classe; si annulla, non si cancella. L'anno ha il
primo e l'ultimo giorno di lezione (`lessons_start_on`, `lessons_end_on`), la scuola i giorni della
settimana con lezione (default lunedì–sabato). Con `annual_minutes_basis = 'calendar'` (default) e
le date di lezione impostate, il monte ore della classe è la somma, giorno di lezione per giorno,
delle ore dell'orario valido quel giorno; senza date o con `teaching_weeks` resta ore settimanali
× 33. `GET /me/today` (anche con `?date=`) non chiede firme nelle classi senza lezione quel
giorno e dice perché (`classesWithoutLessons`). Le impostazioni le cambia la presidenza; date e
chiusure l'amministrazione.
**Perché.** Il cruscotto chiedeva di firmare a Natale; il monte ore deve poter tenere conto delle
chiusure vere.
**Da verificare.** Il monte ore per la validità dell'anno (DPR 122/2009, art. 14, c. 7; C.M.
20/2011) è quello «annuale personalizzato»: se vada calcolato sui giorni effettivi di lezione o
sull'orario ordinamentale (× 33) lo decide la scuola, qui è un parametro. Il ripristino del
4 ottobre come festa nazionale (L. 151/2025) e la sua decorrenza dal 2026 (parametro
`SAINT_FRANCIS_HOLIDAY_FROM`).
## 2026-10-21: webapp di soli componenti client, senza librerie di componenti

**Perché.** Ogni dato arriva dall'API con il cookie di sessione e lo schema di `contracts`: il
browser chiama l'API come un'app mobile o un agente, senza scorciatoie nel server di Next.
Componenti nostri, pochi e accessibili, invece di una libreria: il mockup è semplice e ogni
dipendenza in più è peso e rischio per la certificazione.

## 2026-10-21: test end-to-end sul database di sviluppo, una scuola nuova per esecuzione

**Perché.** I test dell'API usano `registro_test`; la webapp ha bisogno dell'API vera in
esecuzione, che legge il database di sviluppo. Ogni esecuzione crea una scuola nuova con dati
inventati passando dall'API (`apps/web/e2e/demo-school.ts`), così i test non dipendono da quello
che c'era prima e non toccano altre scuole. L'accesso SPID di genitore e studente è simulato
scrivendo la sessione come fanno i test dell'API: in locale non c'è un provider di identità.

## 2026-10-20: misure compensative e dispensative come dato strutturato del PEI/PDP

**Decisione.** Ogni versione di `student_plans` ha `measures`: un elenco (al massimo 60) di misure
di tipo compensativo o dispensativo (L. 170/2010, art. 5), con testo breve e materia (o nessuna:
valgono per tutte). Si scrivono con la versione, come le sezioni; le versioni di prima hanno un
elenco vuoto (colonna additiva con default). `GET students/:id/plan-measures` dà l'elenco compatto
delle misure in vigore (per ciascun piano l'ultima versione dell'ultimo anno), anche per una sola
materia (le sue e quelle generali): lo vedono solo amministrazione e docenti della classe, ogni
lettura in `audit_log` senza il contenuto. Il testo libero delle sezioni non viene mai analizzato.
**Perché.** Al momento di una verifica il docente deve sapere in un colpo d'occhio se può usare
la calcolatrice o dare più tempo, senza aprire tutto il PEI; ricavarlo dal testo libero sarebbe
inaffidabile.
**Da valutare.** Un vocabolario di misure comuni (oggi testo libero breve), misure per le singole
verifiche, l'approvazione del GLO prima che una versione sia «in vigore».

## 2026-10-20: lista di evacuazione calcolata, note sanitarie ristrette e registrate

**Decisione.** `GET classes/:id/evacuation-list` non salva nulla: dagli atti del giorno, con la
stessa regola dell'appello (`expectedInRoom` in `packages/domain/src/presence.ts`), dà chi è atteso
in aula e, a parte, chi manca e perché (assente, non ancora entrato, uscito, fuori classe, non in
aula nell'ora di religione). Senza parametri vale adesso: data e ora di oggi in Italia, ora di
lezione dall'orario delle ore (durante l'intervallo, quella appena finita); con l'orario esatto un
ritardo o un'uscita contano dal minuto, con la sola ora contano dall'ora indicata nell'evento.
Un permesso permanente senza evento registrato non toglie lo studente dalla lista: conta ciò che è
stato registrato. Le note sanitarie (`student_health_notes`: farmaco salvavita, allergia grave,
altro) le scrive e le annulla l'amministrazione, le leggono solo amministrazione e docenti della
classe dello studente (non le famiglie, che le hanno fornite, né gli altri docenti); ogni lettura
passa da `SchoolActions.write` e lascia una riga in `audit_log` senza il testo.
**Perché.** In un'evacuazione il docente deve contare chi c'è, non chi è iscritto; un farmaco
salvavita è un dato sanitario (GDPR art. 9) che serve a chi è in aula, e chi lo ha visto deve
risultare.
**Da valutare.** Avviso nella lista quando uno studente ha note sanitarie (oggi la lista non le
mostra, per non estendere la lettura), lista per plesso o per l'intera scuola, registrare i
tentativi di lettura rifiutati.

## 2026-10-20: ore di Educazione civica e orientamento dalle lezioni, ore di PCTO

**Decisione.** Una lezione può essere marcata, quando la si registra, come Educazione civica e/o
orientamento (`lesson_tags`, solo inserimento come la lezione). `GET classes/:id/mandatory-hours`
somma la durata delle lezioni non annullate dell'anno della classe, una volta per lezione, e
attribuisce l'ora a ogni docente che l'ha firmata (in compresenza a tutti). Soglie di default, come
parametro della regola (`DEFAULT_HOURS_REQUIREMENTS`): Educazione civica almeno 33 ore l'anno in
ogni classe (L. 92/2019, art. 2, c. 3); orientamento almeno 30 ore l'anno in tutte le classi delle
superiori (Linee guida, DM 328/2022), curricolari nelle classi III, IV e V, anche extracurricolari
nelle I e II: lì il registro mostra solo una parte del conteggio (`curricularOnly: false`). Ore di
PCTO per studente (`pcto_activities`): attività, date, tutor, ore con decimali salvate in minuti;
totale delle attività non annullate.
**Perché.** Il coordinatore deve sapere a metà anno quante ore mancano e chi le sta facendo.
**Da verificare.** Che le 30 ore di orientamento valgano per ogni anno di corso come qui (in
particolare nelle classi I e II, dove possono essere extracurricolari) e come le contano le scuole;
il monte minimo di PCTO del triennio per tipo di istituto (L. 145/2018, art. 1, c. 784: 90 licei,
150 tecnici, 210 professionali) non è applicato perché l'indirizzo non dice il tipo di istituto.

## 2026-10-20: provvedimenti disciplinari con organo, tipo, date e note collegate

**Decisione.** `disciplinary_measures`: studente, organo che decide (consiglio di classe,
consiglio d'istituto), tipo (ammonizione, sospensione, sospensione con obbligo di frequenza,
attività a favore della comunità scolastica, altro), data della decisione, inizio e fine, giorni
(obbligatori per le sospensioni e solo per loro), motivazione; le note disciplinari a cui fa
seguito in `disciplinary_measure_notes` (note disciplinari della classe, sullo studente o su tutta
la classe, scritte entro la decisione). Un allontanamento oltre 15 giorni lo decide solo il
consiglio d'istituto (DPR 249/1998, art. 4, c. 6, come modificato dal DPR 235/2007; il limite è un
parametro della regola). Registrano presidenza, segreteria e il coordinatore che insegna nella
classe; annulla solo l'amministrazione; leggono presidenza, docenti della classe, genitori e
studente (`relationToStudent`), nessun altro.
**Perché.** Un provvedimento è un atto con effetti (frequenza, comportamento allo scrutinio) e
dati personali delicati: chi l'ha deciso e su quali fatti deve restare.
**Da verificare.** La L. 150/2024 e il regolamento attuativo hanno modificato lo Statuto (attività
di cittadinanza solidale al posto di alcune sospensioni, sospensione con obbligo di frequenza):
tipi, organi e limiti vanno confrontati con il testo vigente prima dell'uso in una scuola. Da
valutare: impugnazione all'organo di garanzia, comunicazione formale alla famiglia, effetto delle
sospensioni sulla frequenza.

## 2026-10-20: annotazioni del registro di classe, comunicazioni lette in classe

**Decisione.** `class_events`: un atto per un giorno della classe (o alcune ore), di un tipo
chiuso: assemblea di classe, sciopero, uscita didattica, prova di evacuazione, comunicazione letta
in classe, altro (con nota). La lettura in classe collega la comunicazione (vincolo: solo e sempre
per quel tipo), che deve essere indirizzata alla classe o a tutta la scuola e non ritirata; le
prese visione della comunicazione riportano dove e quando è stata letta (`readInClass`). La
scrivono i docenti della classe, il supplente del giorno e la presidenza; la leggono anche
famiglie e studenti della classe. Si annulla una volta, con motivo.
**Perché.** Sul registro cartaceo «letta in classe la circolare n. …» è la prova che gli studenti
ne sono stati informati; senza collegamento quella prova non si ritrova dalla circolare.
**Da valutare.** Uscite di più giorni (oggi un'annotazione per giorno), elenco degli studenti
che partecipano a un'uscita, effetti di sciopero e assemblea sulle lezioni da firmare.

## 2026-10-20: scelta sulla religione, esoneri, permessi permanenti

**Decisione.** `religion_choices`: una scelta valida per studente e anno scolastico (indice unico
parziale; per correggerla si annulla e se ne registra un'altra), con i valori del modulo di
iscrizione: religione cattolica; per chi non se ne avvale attività didattiche alternative, studio
individuale assistito, studio libero senza assistenza, uscita dalla scuola. Nelle ore di
religione (posto di religione nell'orario quell'ora, o lezione registrata della materia di un
posto di religione) chi non se ne avvale risulta `not_attending_religion` e non è atteso in aula;
senza scelta registrata si presume che frequenti. La scelta rivela convinzioni religiose (GDPR
art. 9): la leggono solo presidenza e docenti della classe, l'appello la mostra solo nelle ore di
religione, e la riga di audit non la ripete. `exemptions`: esonero con date (scienze motorie
pratiche, altro con nota), mostrato nell'appello: non cambia la presenza. `standing_permissions`:
permesso di uscita o ingresso a ora fissa in certi giorni, dato da dirigente o vicepreside;
precompila l'appello, l'evento registrato con il permesso prende ora e autorizzazione dal
permesso, non va giustificato, e i suoi minuti rientrano nelle deroghe solo se la presidenza lo
ha indicato (`counts_as_derogation`, secondo le deroghe deliberate dal collegio).
**Perché.** Il registro deve dire chi deve stare in aula; una giustificazione chiesta ogni giorno
per lo stesso pullman è burocrazia.
**Da verificare.** Le opzioni per chi non si avvale dell'IRC vengono dal modulo delle iscrizioni
(nota annuale del Ministero) e dalla L. 121/1985 (art. 9, revisione del Concordato): elenco e
nomi da verificare sull'ultima nota; se l'uscita anticipata permanente rientri o no nelle deroghe
alla validità lo decide il collegio, non il codice.

## 2026-10-20: fuori classe ma presente, appello dell'ora calcolato

**Decisione.** `out_of_class_activities`: studente, giorno, dalla ora alla ora, tipo (PCTO,
orientamento, sportello, gara, assemblea, altro con nota obbligatoria). Non è un evento di
presenza: non costa minuti per la validità dell'anno. Per non avere due atti che si
contraddicono, l'API rifiuta un'assenza oraria in un'ora coperta (`student_out_of_class`) e
un'attività per uno studente assente tutto il giorno (`student_absent`). L'appello di un'ora
(`GET classes/:id/roll-call`) non si salva: si calcola dagli atti del giorno con una regola
sola (`packages/domain/src/presence.ts`), che servirà anche alla lista di evacuazione. Il ritardo
in un'ora vuol dire presente da quell'ora; l'uscita da un'ora vuol dire assente da quell'ora;
con l'ora esatta di entrambi decide l'orario.
**Perché.** Il docente in classe deve sapere chi manca e perché, senza segnare assente chi è a
un'attività della scuola.

## 2026-10-20: ritardi e uscite con ora effettiva, chi autorizza, minuti dall'orario

**Decisione.** `attendance_events` riceve tre colonne facoltative (migrazione additiva, i minuti
già scritti restano): `clock_time`, `authorisation` (docente in classe, presidenza, richiesta del
genitore) e `authorised_by`. Valgono solo per ritardi e uscite anticipate (vincolo `CHECK`).
Il docente che autorizza è chi registra; per la presidenza basta un dirigente o vicepreside;
per il genitore serve il nome, e deve essere un suo genitore o tutore. Nuova tabella `slot_times`
(orario delle ore, con storia come l'orario): dato l'orario della classe quel giorno e le ore
della campanella, i minuti persi sono le parti delle ore prima dell'ingresso (o dopo l'uscita),
intervalli esclusi; l'ora è quella in corso o la successiva (per l'uscita: la prima ora persa,
anche in parte). Se manca l'orario o un'ora non ha la campanella, i minuti si scrivono a mano:
meglio nessun numero che uno sbagliato. I minuti scritti a mano prevalgono su quelli ricavati.
`clockTime` resta facoltativo nell'API perché la webapp di oggi manda solo i minuti.
**Perché.** Sul registro cartaceo il ritardo si scrive con l'ora e la firma di chi ammette; i
minuti per la validità dell'anno (DPR 122/2009, art. 14, c. 7) devono venire dalle ore vere.
**Da valutare.** Orario delle ore per plesso; `clockTime` obbligatorio quando la webapp lo invia.

## 2026-10-20: ruolo della firma, supplenze autorizzate, compiti con data di consegna

**Decisione.** Ogni firma ha un ruolo (`signature_role`): curricolare, ITP in compresenza,
sostegno, religione dalla cattedra del docente nella classe (prima quella della materia della
lezione), oppure supplente. Le firme esistenti hanno ricevuto il ruolo della cattedra del
firmatario (curricolare se non si trova): migrazione additiva con riempimento. La supplenza
(`substitutions`) è un atto per un'ora: data, ora, cattedra del docente assente (che deve essere
della classe, chiave esterna composta), supplente, chi l'ha autorizzata. La autorizzano solo
dirigente e vicepreside (non la segreteria); il supplente deve essere un docente della scuola,
diverso dall'assente e libero in quell'ora (orario e altre supplenze). Con la supplenza il
supplente firma quell'ora, per la materia della cattedra assente, e quel giorno tiene il
registro della classe (presenze, note), ma non voti né verifiche. Una supplenza già firmata non
si annulla: prima si annulla la firma o la lezione. I compiti con consegna
(`homework_assignments`) nascono con la lezione e l'agenda li elenca per data di consegna
(`assignments`); `lessons.homework` resta per i client di prima, elencato per giorno di
assegnazione.
**Perché.** Nel registro cartaceo la supplenza si annota con il nome del supplente e chi l'ha
disposta; senza un atto il supplente firmerebbe un'ora senza titolo. La data di consegna è ciò
che serve a studenti e famiglie.
**Da valutare.** Le ore di supplenza nel cruscotto `GET /me/today`; il supplente che svolge la
propria materia invece di quella dell'assente (oggi non ammesso); la «ora a disposizione» come
dato dell'orario.

## 2026-10-20: PEI e PDP in versioni, accesso ristretto, ogni lettura registrata

**Decisione.** `student_plans`: una riga per versione (studente × anno × tipo × numero), mai
modificata né cancellata (per `registro_app` solo `INSERT` e `SELECT`). Le sezioni sono JSON
con le chiavi del modello (`packages/domain/src/student-plans.ts`): per il PEI i titoli del
modello nazionale (D.I. 182/2020), per il PDP le parti richieste dalle Linee guida DSA (non c'è
un modello nazionale unico); nessun contenuto normativo inventato. Scrivono la presidenza, la
segreteria e i docenti della classe dello studente (anche di sostegno); i genitori leggono; lo
studente e gli altri docenti no. Anche le letture passano da `SchoolActions.write`: ogni accesso
lascia una riga in `audit_log`, senza il contenuto.
**Perché.** Dati sanitari (GDPR art. 9): chi li ha visti deve essere ricostruibile.
**Da valutare.** Registrare anche i tentativi rifiutati (oggi la transazione annullata non
lascia traccia), firma e approvazione del GLO, allegati.

## 2026-10-20: scrutini con proposte calcolate, credito dall'Allegato A, chiusura che congela

**Decisione.** Aprire uno scrutinio (periodo × classe) crea le proposte per ogni studente
iscritto a fine periodo e ogni materia della classe (escluse religione e sostegno): media
ponderata dei voti del periodo, arrotondata con la soglia della scuola
(`schools.grade_proposal_threshold`, default 0,5: da ,50 si sale). Il docente della materia
modifica la proposta finché lo scrutinio è aperto (ogni modifica in `audit_log` con il valore
precedente). Il comportamento lo registra chi presiede il consiglio: presidenza o coordinatore
che insegna nella classe (il ruolo di coordinatore oggi vale per la scuola, non per la classe).
Alla chiusura: media M con il comportamento (Allegato A), credito solo nello scrutinio finale
(ultimo periodo dell'anno) delle classi III, IV, V, con la tabella dell'Allegato A del
D.Lgs. 62/2017 come funzione pura testata riga per riga; si assegna il minimo della fascia, il
massimo solo se il consiglio lo indica e il comportamento è almeno 9 (art. 15, c. 2-bis, da
L. 150/2024). Chiudere è l'atto: un trigger rifiuta ogni modifica successiva.
**Perché.** Proposte e crediti calcolati, non ricopiati a mano.
**Da valutare.** Ricalcolo delle proposte se arrivano voti dopo l'apertura, giudizi per religione
e attività alternativa, sospensione del giudizio e non ammissione, verbale e tabellone.

## 2026-10-20: orario settimanale con storia, monte ore = ore settimanali × 33

**Decisione.** `timetable_entries`: cattedra × giorno della settimana × ora, con durata e date di
validità. Un cambio d'orario chiude la riga vecchia (`valid_to`, solo all'indietro: trigger) e ne
apre una nuova, così l'orario di un giorno passato non cambia. La cattedra deve essere della
classe (chiave esterna composta con `teachings`); lo stesso docente non può stare in due classi
nella stessa ora (controllo nell'API). Il monte ore annuale per la validità dell'anno è
ore settimanali × 33 settimane (come negli ordinamenti, es. DPR 89/2010), calcolato
dall'orario valido oggi; il numero scritto a mano sulla classe resta solo se l'orario non c'è.
Un'ora in compresenza conta una volta. Il cruscotto usa l'orario per le ore esatte da firmare;
per le classi senza orario resta la regola «nessuna lezione firmata oggi per la cattedra».
Le assenze di un giorno intero continuano a costare le lezioni registrate quel giorno.
**Perché.** La validità non deve dipendere da un numero battuto a mano quando l'orario esiste.
**Da valutare.** Monte ore personalizzato per studente (esoneri, ingresso in corso d'anno),
calendario delle chiusure.

## 2026-10-20: colloqui come prenotazioni vere, capienza garantita dal database

**Decisione.** Il docente pubblica orari (`meeting_slots`: inizio, durata, capienza, luogo) che
non si sovrappongono tra loro; il genitore o tutore (ruolo effettivo, quindi SPID o CIE) prenota
per un proprio figlio solo con i docenti della sua classe. Una sola prenotazione valida per
studente e orario (indice unico parziale), nessun genitore in due colloqui sovrapposti, capienza
controllata dalla regola di dominio e, per le prenotazioni concorrenti, da un trigger che blocca
la riga dell'orario. Annullare un orario annulla le sue prenotazioni nello stesso atto.
Le famiglie vedono quanti posti sono presi, mai i nomi degli altri.
**Perché.** Una richiesta scritta a mano non dice se c'è posto; una prenotazione sì.

## 2026-10-20: comunicazioni con destinatari risolti alla pubblicazione e presa visione unica

**Decisione.** Tre ambiti: scuola (per ruoli, solo presidenza e segreteria), classe (docenti,
genitori che ricevono comunicazioni, studenti; scrivono i docenti della classe) e persone
(membri della scuola; scrive il personale). Alla pubblicazione i destinatari diventano righe di
`communication_recipients`; la presa visione è `read_at`, scritta una volta (trigger) e
registrata in `audit_log`. Chi non è destinatario, autore o presidenza riceve 404, non 403.
Una comunicazione non si modifica: si ritira con motivo.
**Perché.** «Chi doveva leggere» non deve cambiare se domani cambiano classi o ruoli, e la presa
visione ha valore di prova: un orario, una volta sola.

## 2026-10-20: verifiche con limite della scuola, controllo prima del salvataggio

**Decisione.** Tabella `assessments` (verifiche programmate per classe, data, materia, tipo),
tracciata come un atto (si annulla, non si cancella). Limite in `schools`: verifiche al giorno
(default 2) e alla settimana (lunedì–domenica, `null` = nessun limite). La regola è una sola
(`packages/domain/src/assessments.ts`): `POST assessments/check` la applica senza salvare,
`POST assessments` la impone con `assessment_limit_exceeded`, bloccando la riga della classe
perché due docenti non prendano insieme l'ultimo posto. Contano tutti i tipi di verifica.
I compiti restano `lessons.homework`: l'agenda li legge, non li duplica.
**Perché.** Il conflitto si scopre quando si programma, non in classe.
**Da valutare.** Quali tipi contano per il limite (oggi tutti) e la data di consegna dei compiti.

## 2026-10-20: cruscotto del docente calcolato dalle cattedre, senza tabelle

**Decisione.** `GET /me/today` non salva nulla: legge le cattedre valide oggi e ne ricava ore da
firmare, giustificazioni da accettare e studenti a rischio (validità dell'anno a rischio o oltre
il limite; media sotto il 6 nel periodo corrente in una materia del docente). Le regole sono in
`packages/domain/src/today.ts`, il calcolo della validità è condiviso con la scheda studente
(`apps/api/src/students/validity.ts`).
**Perché.** Gli altri registri mostrano i dati; questo dice cosa fare. Senza tabelle non c'è
uno stato da tenere allineato. Senza orario settimanale, «ora da firmare» vuol dire «nessuna
lezione firmata oggi per quella cattedra» (`basis: 'teaching'`); con l'orario diventa l'ora esatta.

## 2026-10-19: accesso con password, SPID e CIE, metodi ammessi per ruolo

**Decisione.** Su indicazione dell'umano: password, SPID e CIE (non Google o Microsoft). Per
default genitori e studenti solo SPID e CIE, il personale anche con password; controllo a ogni
richiesta sui ruoli effettivi.
**Perché.** CAD, art. 64 (DL 76/2020): per i cittadini la PA usa SPID e CIE. Dettagli in
`docs/auth.md`.

## 2026-10-19: SPID e CIE tramite iam-proxy-italia, come provider OIDC

**Perché.** SPID è SAML2 con regole proprie che le librerie generiche non rispettano; il proxy di
Developers Italia le gestisce e ci espone OIDC standard, che Better Auth sa usare.
**Scartate.** Implementare SAML SPID nell'API (complesso, da certificare da zero).

## 2026-10-19: ruolo di database `registro_auth` per il login

**Perché.** Il login avviene prima di sapere la scuola e quindi non può passare dalle policy per
scuola; dare a `registro_app` l'accesso a tutti gli utenti avrebbe rotto l'isolamento. Un ruolo
separato vede solo utenti e tabelle `auth_*`.

## 2026-10-19: una sola copia di drizzle-orm

**Perché.** Better Auth porta `kysely`, dipendenza opzionale di drizzle: pnpm creava una seconda
variante di `drizzle-orm`. `kysely` è dichiarato anche in `packages/db` perché tutti risolvano la
stessa copia.

## 2026-10-19: modello dati completo del registro core subito, poi raffinare

**Decisione.** Su indicazione dell'umano: invece di una fase 1 minima, tutto il modello del
registro core in una volta (sedi, gruppi trasversali, cattedre, iscrizioni, tutele, lezioni,
voti, presenze, giustificazioni, note), da raffinare con l'uso.
**Perché.** Il dominio è noto (giua@school come riferimento) e cambiare lo schema dopo, con dati
veri, costa più che disegnarlo intero ora.

## 2026-10-19: atti del registro immutabili, annullamento unico

**Decisione.** Nessun `DELETE` né modifica del contenuto per l'applicazione; annullamento con
autore e motivo imposto da permessi sulle colonne e trigger.
**Perché.** Il registro ha valore di atto pubblico: una correzione deve restare visibile.
**Da rivedere.** La correzione degli argomenti di lezione entro la giornata (`docs/data-model.md`).

## 2026-10-19: chiavi esterne composte con la scuola

**Perché.** Le chiavi esterne normali vengono controllate senza RLS: senza `(school_id, id)` una
riga di una scuola potrebbe riferirsi a una riga di un'altra. Dimostrato dal test
«refuses a row of this school pointing at another school's student».

## 2026-10-19: voto di comportamento con gli scrutini

**Perché.** Lo attribuisce il consiglio di classe in sede di scrutinio; nel registro quotidiano
ci sono le note.

## 2026-10-19: utenti globali

**Perché.** La stessa persona può essere docente in una scuola e genitore in un'altra. L'app la
vede solo attraverso un ruolo nella scuola corrente (policy su `memberships`). La ricerca
dell'utente al login, prima di sapere la scuola, si farà con l'autenticazione.

## 2026-10-17: riscrivere da zero in TypeScript invece di partire da un fork

**Decisione.** Progetto nuovo in TypeScript/Node. giua@school resta il **riferimento per le
regole di dominio** (scrutini, pagelle, colloqui): stessa licenza AGPL, quindi si può studiare
e, se serve, riprendere codice citandone la provenienza.
**Perché.** Il prodotto va oltre il registro (strumenti per i docenti, integrazioni, API
pubbliche, agenti AI) e si vuole un solo linguaggio dal server all'app.
**Scartate.** Fork di giua@school (PHP/Symfony, codice buono ma un solo manutentore e interfaccia
lato server); LAMPSchool (circa 2.600 query SQL concatenate, login MD5: non certificabile).

## 2026-10-17: primo modulo il registro core, prima utenza le superiori

**Decisione.** Voti, assenze, argomenti, famiglie per la secondaria di II grado; modello dati
aperto agli altri ordini. Scuola pilota: IPSEOA «Buontalenti», Firenze.

## 2026-10-17: Docker su Coolify, server in UE

**Decisione.** Container standard; il nostro servizio su Coolify in UE; le scuole possono
installare con `docker compose`.
**Perché.** Server sempre acceso (job, notifiche, audit), dati sotto il nostro controllo
(requisito per ISO 27001 e ACN), stesso artefatto per noi e per chi installa in proprio.
**Scartate.** Vercel + Neon (serverless, dati fuori controllo); Kubernetes (troppo per ora).

## 2026-10-17: AGPL-3.0-or-later

**Perché.** Chi offre il registro come servizio deve pubblicare le proprie modifiche: nessuno
può prenderlo e rivenderlo chiuso. Compatibile con giua@school e LAMPSchool (AGPL).

## 2026-10-17: NestJS 12 su Fastify per l'API

**Perché.** Struttura a moduli, dependency injection e guard per i ruoli: convenzioni forti per
molti contributori (chi arriva da Symfony si orienta). Fastify è più veloce di Express.
**Scartate.** Fastify o Hono da soli (meno convenzioni per un dominio grande).

## 2026-10-17: TypeScript 6.0, non 7.0

**Perché.** TypeScript 7 (compilatore nativo) è uscito, ma la CLI di NestJS 12 dipende da
`~6.0` e Nest ha bisogno di `emitDecoratorMetadata`. Si passa a 7 quando Nest lo supporta.

## 2026-10-17: Drizzle invece di Prisma

**Perché.** Migrazioni in SQL leggibile e rivisto, policy RLS e grant scritti accanto allo
schema, nessun database ombra. In arthistory `prisma migrate diff --shadow-database-url` ha
svuotato il database di produzione (09/10/2026): qui quel percorso non esiste.

## 2026-10-17: Row-Level Security di Postgres per l'isolamento tra scuole

**Perché.** L'isolamento non deve dipendere da un `WHERE` ricordato in ogni query. Con un ruolo
applicativo senza `BYPASSRLS` e `set_config` locale alla transazione, un errore nel codice
mostra zero righe, non quelle di un'altra scuola. Vedi `docs/architecture.md`.

## 2026-10-17: zod 4 per la validazione e l'OpenAPI, senza nestjs-zod

**Perché.** `nestjs-zod` 5.5 supporta Nest fino alla 11. zod 4 genera da solo JSON Schema per
OpenAPI 3.0; la pipe di validazione è di 20 righe (`apps/api/src/common/zod-validation.pipe.ts`).
Una dipendenza in meno, e gli stessi schemi servono anche alla webapp.

## 2026-10-17: pacchetti in CommonJS

**Perché.** Nest funziona in CommonJS senza attriti; Next e vitest consumano CommonJS senza
problemi. Si rivaluta quando Nest sarà nativamente ESM.

## 2026-10-17: Biome invece di ESLint + Prettier

**Perché.** Un solo strumento, una sola configurazione, molto veloce. `useImportType` è spento:
Nest legge i tipi dei parametri del costruttore a runtime e un `import type` li cancellerebbe.

## 2026-10-17: niente MinIO nel compose di sviluppo

**Perché.** L'immagine Docker ufficiale di MinIO non è più scaricabile dal registro pubblico. Oggi nessuna
funzione usa file: lo storage si sceglie quando serve (voce in `docs/gaps.md`).

## 2026-10-17: AGENTS.md unica guida, CLAUDE.md è un link

**Perché.** Il progetto si sviluppa con più agenti (OpenCode, Claude Code). Il contenuto esiste
una volta sola (modello storytold/artcraft). `memory/` contiene solo `memory/current-task.md`; gli altri
file lì sono link ai documenti in `docs/`. Tutta l'organizzazione è in git: niente cartelle
private come `craftrules/`, `log/`, `plan/` in storytold/photocraft.

## 2026-10-21 — Migrazioni: un nostro esecutore al posto di quello di drizzle

Il migratore di drizzle applica tutte le migrazioni in sospeso in una sola transazione. Postgres non
permette di usare un valore di enum aggiunto in una transazione ancora aperta (55P04), quindi un
database esistente non si aggiornava oltre la 0071. `runMigrations()` (`packages/db/src/migrator.ts`)
usa la stessa tabella `drizzle.__drizzle_migrations` (hash e date identici), ma fa una transazione per
migrazione ed esegue prima gli `ALTER TYPE … ADD VALUE` con `IF NOT EXISTS`. Regola che ne segue:
una migrazione può usare un valore di enum aggiunto in una migrazione precedente o nella stessa.
Il test `packages/db/src/migrator.test.ts` aggiorna un database fermo alla 0037.

## 2026-10-21 — Giorni di chiusura: rifiutati lezioni, assenze e attività fuori classe

Nei giorni in cui la classe è chiusa (festività nazionale, chiusura della scuola, del plesso o della
classe nel calendario) `POST /lessons`, `POST /attendance-events` e `POST /out-of-class` rispondono
422 `school_closed` (`apps/api/src/common/api-errors.ts`, controllo in
`apps/api/src/calendar/school-calendar.ts` › `requireOpenDay`). I giorni fuori dal periodo delle
lezioni o non di lezione della settimana non si rifiutano qui: un sabato di recupero o una lezione
prima dell'inizio si gestiscono con il calendario (CAL-1), non con un rifiuto che bloccherebbe il
registro di una scuola configurata a metà.

## 2026-10-21 — Ora e autorizzazione di ritardi e uscite: obbligatorie su richiesta del client

`POST /attendance-events` accetta `strict: true`: con questo campo un ritardo o un'uscita anticipata
senza `clockTime` (400 `clock_time_required`) o senza `authorisation` (400 `authorisation_required`)
è rifiutato, salvo un permesso permanente che li dà già. Senza il campo il comportamento resta quello
di prima (bastano i minuti), così un client che non conosce `strict` non si rompe (regola d'oro 5).
La webapp lo manda sempre. Quando tutti i client noti lo mandano, si può decidere di renderlo
predefinito con una nuova versione dell'API.

## 2026-10-21 — Provvedimenti: notifica come «nota» e sospensione nell'appello

Un provvedimento disciplinare mette in coda una notifica alla famiglia (e allo studente
maggiorenne) con il tipo `note` già esistente: un tipo nuovo vorrebbe dire un valore nuovo
dell'enum `notification_kind`, cioè una migrazione, e le preferenze delle famiglie sulle note
valgono bene anche per i provvedimenti. La notifica porta solo l'atto, non il testo.
Nei giorni di una sospensione (`kind: 'suspension'`, non quella «con obbligo di frequenza»)
l'appello e la lista di evacuazione mostrano lo studente `suspended`: non è un'assenza registrata,
quindi non chiede giustificazione. I giorni sono giorni di lezione della classe a partire da
`startsOn` (`packages/domain/src/discipline.ts` › `suspensionDays`). Se i giorni di sospensione
debbano contare nel limite di assenze per la validità dell'anno è **da verificare** con un esperto:
oggi non contano.

## 2026-10-21 — Uscite: un accompagnatore in più per ogni partecipante con PEI

All'approvazione di un'uscita (`POST /field-trips/:id/approve`) servono, oltre agli accompagnatori
per il numero di partecipanti autorizzati, uno in più per ogni partecipante autorizzato che ha un
PEI nell'anno dell'uscita (422 `extra_companion_required`, `packages/domain/src/trips.ts`). La
risposta dice solo che manca un accompagnatore, mai chi ha il PEI. Il numero (uno per studente) è
**da verificare** con un esperto (C.M. 291/1992 e regolamento d'istituto: a volte uno ogni due).

## 2026-10-21 — Chi assegna i ruoli del personale non di dirigenza

I ruoli del personale che non sono di dirigenza (docente, coordinatore, assistenti amministrativi e
tecnici, collaboratori scolastici, animatore digitale, referenti) li assegna chi gestisce il
registro (capacità `register.admin`: presidenza, segreteria, DSGA, ufficio alunni) con
`POST /members`; dirigenza e DSGA solo il dirigente (`mayGrantRole`). Un docente riceve 403
`role_required`. Resta così finché la scuola non chiede un ufficio del personale separato: allora
si sposterà sulla capacità `staff.admin`. Test in `apps/api/src/people/grant-roles.e2e.test.ts`.
L'elenco del solo personale è `GET /staff-members` (senza famiglie e studenti).

## 2026-10-21 — Ferie dei docenti nei giorni di lezione; visita fiscale fuori dal registro

**Ferie durante le lezioni.** Un docente può prendere nei giorni di lezione al massimo sei giorni di
ferie nell'anno scolastico (CCNL 2006-09, art. 13, c. 9, confermato dal CCNL 2019-21), contando
le domande già presentate o approvate; oltre, `POST /staff-requests` risponde 422
`holiday_lesson_days_exceeded` (`packages/domain/src/staff-requests.ts`, `teacherHolidayLessonDays`).
I giorni di lezione sono quelli del calendario della scuola. La condizione del contratto («senza
oneri per l'amministrazione», cioè se i colleghi possono sostituire) la valuta il dirigente quando
decide: il registro non la calcola. Al personale ATA il limite non si applica.

**Visita fiscale.** Il registro non chiede la visita fiscale: la richiesta all'INPS la fa il
dirigente o la segreteria sul portale dell'INPS, che è la fonte. Il registro conserva solo la
comunicazione di malattia (protocollata, senza diagnosi né dettagli sanitari) e l'assenza che ne
segue. Se un giorno servisse annotare che la visita è stata chiesta, sarà una colonna nuova (una
migrazione) e una scheda a parte. Da verificare con un esperto del personale scolastico.

## 2026-10-21 — Segnatura di protocollo

**Fonte.** Linee guida AgID sulla formazione, gestione e conservazione dei documenti informatici
(maggio 2021, in vigore dal 1° gennaio 2022), allegato 6 «Comunicazione tra AOO di documenti
amministrativi protocollati»; DPR 445/2000, art. 55 (la segnatura) e art. 57 (numero di almeno
sette cifre, rinnovato ogni anno).

**Decisione.** `protocolSegnatura` (`packages/domain/src/protocol.ts`) produce dai dati di una
registrazione il timbro testuale («codice IPA - AOO - registro - numero - data - verso») e un
`Segnatura.xml` con l'identificatore (codice amministrazione, AOO, registro, numero, data), verso,
oggetto, classifica e impronta SHA-256 del documento. I codici si validano come codici (lettere,
cifre, trattino basso). L'XML segue la struttura dell'allegato in forma ridotta: prima di
scambiare documenti con un'altra AOO va **verificato** contro lo schema XSD ufficiale. Il collegamento
con le registrazioni vere aspetta le colonne della scuola per IPA e AOO (scheda PROT-7).

## 2026-10-21 — Antivirus sugli allegati: ClamAV via clamd, controllo prima di salvare

Ogni allegato si controlla prima che un solo byte arrivi allo storage
(`apps/api/src/storage/virus-scanner.ts`): un file infetto riceve 422 `file_infected`; se il
controllo non riesce (demone spento, tempo scaduto) 422 `virus_scan_failed`, mai «pulito» per
difetto. In produzione `VIRUS_SCANNER=clamd` con `CLAMD_HOST`/`CLAMD_PORT`: ClamAV è libero, gira in
UE sulla nostra infrastruttura e il file non esce verso terzi. In sviluppo e nei test il driver
`test-signature` riconosce solo il file di prova EICAR: non protegge da nulla e serve a provare la
catena. `none` lo spegne. Da aggiungere al deploy (OPS-1): il container ufficiale di ClamAV con le firme
aggiornate.

## 2026-10-21 — pagoPA: callback firmata del partner e riconciliazione

**Callback.** Il partner notifica un pagamento con `POST /payments/callback` (senza sessione né
intestazione della scuola): corpo `{ schoolId, iuv, paidAt, paymentReference }`, intestazione
`x-signature` = HMAC-SHA256 esadecimale dei quattro campi uniti da a capo, con il segreto
`PAYMENTS_CALLBACK_SECRET` concordato con il partner (`packages/domain/src/payments.ts`).
Firma sbagliata o segreto non configurato: 401 `invalid_signature`, senza leggere nulla. La scrittura
avviene dentro la scuola indicata (RLS) ed è registrata in `audit_log` come `actorKind: 'system'`
(`SchoolActions.system`). Ripetere la callback non cambia nulla. Si firmano i campi e non il corpo
grezzo perché Fastify consegna il JSON già letto; il formato esatto va **concordato** con il
partner scelto (PAG-1, PAG-2) e adattato nel driver.

**Riconciliazione.** `POST /payment-notices/reconcile` (chi gestisce i pagamenti, da chiamare
periodicamente) legge presso il partner ogni avviso aperto e registra i pagamenti; poi annulla
presso il partner le posizioni aperte che il registro non conosce (aperte da una richiesta la cui
transazione è fallita), perché nessuna famiglia possa pagarle. L'interfaccia `PaymentGateway` ha
per questo `openPositions(schoolId)`.

## 2026-10-21 — PDF generati dall'API con pdf-lib

La pagella in PDF (`GET /scrutinies/:id/report-cards/:studentId/pdf`) si costruisce nell'API con
`pdf-lib` 1.17.1 (MIT, JavaScript puro, nessun binario né servizio esterno: i dati non escono dal
server), dagli stessi dati della pagella JSON e con gli stessi permessi. Font standard Helvetica
(WinAnsi): i caratteri che non ha diventano «?» invece di far fallire il documento; per nomi in
alfabeti diversi servirà incorporare un font libero (per esempio Titillium Web, il carattere di
Designers Italia). Il PDF non è firmato digitalmente: la firma del dirigente (PAdES) è un lavoro a
parte. La stessa libreria servirà per l'avviso pagoPA stampabile (PAG-3).
Superata il 20/11 da «PDF taggati con PDFKit e Noto Sans incorporato (A11Y-15)».

## 2026-10-21 — Titolario completato quando serve

**Decisione.** Quando un caso d'uso protocolla da solo (domanda del personale, circolare firmata) e
la classe del titolario manca, la classe si aggiunge dal titolario predefinito, con la classe che
la contiene se manca anche quella. Si rifiuta (`protocol_class_missing`) solo un codice che non è
nel titolario predefinito.

**Perché.** Prima bastava una circolare firmata (che crea I e I.1) perché la scuola risultasse
«con un suo titolario»: da lì ogni domanda del personale era rifiutata e il pulsante «Carica il
titolario» spariva. L'ha trovato l'e2e dello sportello dopo l'unione dei rami del 21/10. Test:
`apps/api/src/protocol/titolario.e2e.test.ts`.

## 2026-10-22 — SPID e CIE collegati anche a un'email non verificata

**Decisione.** `account.accountLinking.requireLocalEmailVerified: false` in
`apps/api/src/auth/auth.ts`: un'identità SPID o CIE si collega alla persona registrata dalla scuola
anche se la sua email non risulta verificata.

**Perché.** La segreteria registra genitori e studenti senza verificare l'email (la verifica è
proprio SPID o CIE), e Better Auth di default rifiuta il collegamento (`account_not_linked`): il
primo accesso SPID di ogni genitore sarebbe fallito. L'ha trovato la prova con il provider OIDC
finto (`apps/api/src/auth/spid-sign-in.e2e.test.ts`). Il rischio che la regola di Better Auth
evita (qualcuno che si registra da solo con l'email di un altro) qui non c'è: nessuno si registra
da solo (`disableSignUp`) e la persona si trova per codice fiscale (`matchIdentity`).


## 2026-10-23 — Si toglie uno studente da un gruppo di classe

**Decisione.** `POST /study-groups/:id/members/remove` (con `enrollmentIds`) cancella la riga di
`study_group_members` e scrive in `audit_log` chi è uscito e chi l'ha tolto; non c'è una data di
fine dell'appartenenza.

**Perché.** L'appartenenza a un gruppo è un'impostazione, non un atto: assenze, voti e firme
restano sugli atti propri, e la tabella ha già il permesso `DELETE` per `registro_app`
(`0003_core_rls.sql`). Una data di fine vorrebbe una migrazione (la tabella non ha un id né
colonne di fine) per un'informazione che il registro di audit già conserva. La scheda chiedeva
`POST /study-group-members/:id/end`: senza id dell'appartenenza la rotta parte dal gruppo.
**Alternative scartate.** Colonna `ends_on` con migrazione: da riprendere se servirà sapere chi
era nel gruppo in una data passata (per esempio l'appello di un giorno già trascorso).

## 2026-10-26 — Pulsanti SPID e CIE con i loghi ufficiali, un solo pulsante SPID

**Decisione.** La pagina di accesso usa i loghi ufficiali di SPID e CIE dentro pulsanti blu `#06c`
disegnati con il nostro CSS, senza il JavaScript né il menu dei gestori del kit AgID.

**Perché.** La scelta del gestore SPID la fa la pagina di iam-proxy-italia, quindi il menu del kit
sarebbe un doppione (e porterebbe jQuery). Il kit SPID è in EUPL-1.2, compatibile con AGPL-3.0; i
loghi sono marchi di AgID e del Ministero dell'Interno, pensati per i fornitori di servizi.
**Da verificare.** [cie-graphics](https://github.com/italia/cie-graphics) non dichiara una licenza: confermare che il logo CIE si
possa distribuire nel repository (in alternativa si scarica al momento dell'installazione), e
controllare i pulsanti con le linee guida aggiornate di AgID e del Ministero prima dell'adesione
(AUTH-4).
**Alternative scartate.** Il kit `spid-sp-access-button` intero, con l'elenco dei gestori.

## 2026-10-26 — Importare da Excel e da Google Sheets

**Decisione.** Un file `.xlsx` si converte in CSV nel browser (`apps/web/src/lib/spreadsheet.ts`,
con `read-excel-file`) e va all'API come un CSV; le celle copiate da un foglio arrivano separate da
tabulazioni e `parseCsv()` le riconosce. Da Google Sheets si scarica in `.xlsx` o si copia e incolla.

**Perché.** L'API resta una sola (`POST /imports`, `csv`) e controlla ogni riga come prima; il file
Excel, che è uno zip, non si apre sul server. Un collegamento diretto a un foglio Google vorrebbe
un foglio condiviso «chiunque abbia il link» (dati di studenti esposti) o l'accesso OAuth a Google
(un servizio esterno da dichiarare nel registro dei trattamenti).
**Alternative scartate.** SheetJS da npm (versione ferma con vulnerabilità note); conversione
nell'API; import da link di Google Sheets.

## 2026-10-26 — Controlli dei form disegnati da noi su React Aria Components

**Decisione.** Select, date, ore e checkbox sono componenti nostri (`apps/web/src/components/fields.tsx`)
costruiti su `react-aria-components` (Adobe, Apache-2.0) con `@internationalized/date`; l'aspetto,
sullo stile di Linear chiesto dall'umano, è tutto in `globals.css` (`.f-*`).

**Perché.** L'umano ha bocciato i controlli nativi («robe standard»). Una select o un calendario
fatti a mano sbagliano facilmente tastiera e lettori di schermo, che per la PA sono un obbligo
(WCAG 2.1 AA); React Aria li risolve senza imporre una grafica e conosce il calendario italiano.
Ogni controllo manda una stringa con `name`, quindi i form con `FormData` restano uguali.
**Alternative scartate.** Radix UI (niente campo data); shadcn/ui (porta Tailwind e un aspetto
già visto ovunque); controlli fatti a mano.

## 2026-10-26 — Titillium Web, blu del Ministero e icone Phosphor

**Decisione.** Titillium Web al posto di Inter, `--ink` `#003366` al posto di `#17324d`, Phosphor
al posto di Lucide.

**Perché.** L'umano vuole una cosa istituzionale e più moderna. Titillium e `#003366` sono quelli
dei siti del Ministero (verificato il 26/10 sul suo foglio di stile) e di Designers Italia; Inter
era rimasto per le cifre tabulari, ma le cifre di Titillium sono già tutte larghe uguali (misurate
nel browser). Phosphor ha più pesi (il duotone segna la voce attiva) e un disegno più morbido.
**Effetti.** Titillium a parità di corpo è più piccolo: tutte le dimensioni sono salite di un punto
(base 15 px); non ha il peso 500, quindi i 500 sono diventati 600.

## 2026-10-27 — La segreteria digitale diventa la prossima priorità

**Decisione dell'umano.** Il gestionale di segreteria (personale, gestione documentale, contabilità,
inventario, compensi, flussi SIDI) entra nel prodotto come fase 9 e diventa la priorità dopo il
registro. Piano e ordine dei moduli: `docs/plans/2026-10-27-segreteria-digitale.md`.

**Perché.** Argo vince su Spaggiari per l'integrazione con l'amministrazione; noi abbiamo già un
solo database, un solo audit e una sola API per registro e segreteria, quindi ogni fatto del
registro può produrre da sé gli atti amministrativi che ne derivano. Si parte dal personale, il
modulo più vicino a ciò che esiste; la contabilità si progetta presto ma si costruisce dopo, perché
vuole partner esterni (banca cassiere, Sistema di Interscambio, conservatore).
**Alternativa scartata.** Integrarsi con i gestionali esistenti: avrebbe lasciato i dati copiati tra
due sistemi, che è proprio il difetto da superare.

## 2026-10-27 — Supplenze dell'ultimo minuto: ore liberate e ordine dei candidati

**Decisione.** Un docente la cui classe è fuori in quell'ora (classe chiusa, uscita, stage o PCTO
della classe, il nuovo evento `work_placement`, migrazione 0122) è libero e compare come candidato
«liberato». Ordine (`rankCandidates`, `packages/domain/src/cover.ts`): in fondo chi cambierebbe
plesso nell'ora prima o dopo; poi prima chi non costa un'ora eccedente (a disposizione, liberato,
con minuti da recuperare); dentro ogni gruppo chi insegna nella classe, poi nella stessa sezione,
poi a disposizione, liberato, minuti dovuti, già a scuola, meno supplenze nel mese. Il cruscotto
mostra i motivi (`reasons`).

**Perché.** Richiesta dell'umano: le sostituzioni dell'ultimo minuto si decidono in pochi minuti e
le ore liberate dalle classi fuori sono le prime da usare. La continuità con la classe conta più del
carico del mese. **Da verificare** con un DS: l'ordine tra ora a disposizione e ora liberata, e se il
cambio di plesso debba escludere invece di mettere in fondo.

## 2026-10-27 — Organigramma: gruppi di lavoro come organi collegiali, una sola tabella di incarichi

**Decisione.** L'organigramma di un anno (ORG-1, `GET /organigram`) si compone da ciò che esiste e
da una sola tabella nuova. Commissioni e gruppi di lavoro sono organi collegiali di tipo `committee`
(i dipartimenti di tipo `department`) con i loro `body_members`: il presidente (`chair`) è il
referente. I coordinatori di classe si leggono da `class_groups.coordinator_id`. La dirigenza
(dirigente, vicepreside, DSGA) dai ruoli. Tutto il resto è un incarico in `staff_assignments`
(prefisso `sas`, migrazioni 0123 e 0124): tipo chiuso (collaboratore del DS, responsabile di plesso,
funzione strumentale, referente, tutor PCTO, tutor di stage, animatore digitale, figura della
sicurezza, altro) più un titolo libero, con classe o plesso quando servono e le date. Lo registra
e lo annulla la presidenza; lo legge tutto il personale. Mostrato è ciò che vale oggi (o il primo o
l'ultimo giorno di un anno non iniziato o finito).

**Perché.** Le commissioni hanno già componenti, sedute, verbali e delibere: una seconda tabella di
«gruppi» le avrebbe duplicate. Gli incarichi sono tanti e diversi da scuola a scuola: un tipo per
raggrupparli e un titolo per dire quale bastano, senza un enum che cresce a ogni referente.
I ruoli per i permessi (`digital_animator`, `pcto_referent`, …) restano separati: un incarico
descrive, non dà accessi. **Da verificare**: la sezione di Amministrazione trasparente per la
versione pubblica (ORG-2) e se le figure della sicurezza vadano distinte per tipo (RSPP, preposto,
addetti: D.Lgs. 81/2008).


## 2026-10-29 — Cruscotto delle supplenze: ore coperte, ore contese, nessuno disponibile

**Decisione.** `GET /cover/dashboard` (SUB-3) restituisce anche `covered`: le ore delle assenze già
date a un supplente, con `substitutionId` e il nome, così l'ora resta nel cruscotto («✓ Supplenza a
…») e si toglie annullando la supplenza con un motivo (`POST /substitutions/:id/cancel`). Annullare
una supplenza annulla anche, con lo stesso motivo, la voce della banca ore che recuperava
(`substitution_id`): i minuti tornano dovuti. `uncovered` resta com'era (solo le ore senza
supplente: un client vecchio non vede cambiare il significato) con in più `contested`: nella stessa
ora le ore ancora da coprire sono più dei docenti distinti proposti (`contestedHours` in
`packages/domain/src/cover.ts`, come `oreDaCoprire` di `teachers-table`); un'ora senza candidati non
è «contesa», è scoperta, e va in cima all'elenco. Nella web si assegna con un clic sul nome (i primi
quattro come pulsanti, gli altri in un elenco) e una conferma, con «Recupera ore dovute» già spuntato
per chi deve minuti.

**Perché.** Richiesta dell'umano del 29/10, sul modello dello strumento che la scuola usa già: chi
decide vede in un colpo solo cosa è fatto e cosa manca, e capisce quando una scelta toglie un docente
a un'altra ora. Un'ora che sparisce dopo l'assegnazione faceva perdere il filo.

## 2026-10-29 — Il sostegno nelle supplenze dell'ultimo minuto

**Decisione.** (SUB-5, richiesta dell'umano del 29/10.) Nel cruscotto delle supplenze:
1. un docente di sostegno (cattedra `support`) in compresenza **non** fa risultare coperta l'ora di
   un collega curricolare assente: è in classe per lo studente. L'ora resta scoperta e lui è un
   candidato marcato `supportInClass` («sostegno in classe»): non costa un'ora eccedente, ma tra chi
   non costa viene per ultimo, perché lo studente resterebbe senza sostegno. Non è mai proposto per
   un'altra classe (come in SUB-4: niente spostamenti del sostegno altrove);
2. un docente di sostegno è **liberato** (`followedStudentAbsent`, «studente seguito assente») quando
   gli studenti della classe con un PEI sono tutti fuori dalla scuola in quell'ora: assenti, sospesi,
   non ancora entrati o già usciti (`followedStudentsAway` in `packages/domain/src/cover.ts`). Fuori
   classe per un'attività o non avvalentisi in un'ora di religione restano a scuola: il docente non è
   libero. Allora è candidato senza costo per qualsiasi classe, come chi è liberato dalla classe fuori;
3. quando è assente un docente di sostegno, la sua ora è da coprire anche se il curricolare è in
   classe (`supportPost` sull'ora), salvo che un altro sostegno sia in classe o che gli studenti seguiti
   siano tutti assenti; tra i candidati vanno prima gli altri docenti di sostegno (motivo
   `support_teacher`, «docente di sostegno»), poi gli altri nell'ordine solito;
4. «Studente seguito» = studente iscritto alla classe con almeno una versione di PEI. Il cruscotto
   legge solo che il PEI esiste, mai il contenuto, e non restituisce né il nome dello studente né la
   disabilità: solo i booleani e il motivo. Il foglio firme non porta motivi. La lettura non finisce
   in `audit_log` come una lettura del PEI, perché del PEI non si legge nulla.

`POST /cover/assign` accetta un candidato con una lezione sua in quell'ora quando il cruscotto lo dà
libero (classe fuori, studenti seguiti assenti, sostegno nella classe da coprire): prima lo rifiutava
con `substitute_busy`, anche per i liberati del 27/10.

**Perché.** Il docente di sostegno è assegnato alla classe per l'inclusione dello studente
(D.Lgs. 66/2017); spostarlo toglie un sostegno, ma quando lo studente non c'è è la risorsa più
naturale e non costa. **Da verificare** con un DS e con la normativa sull'uso del docente di sostegno
per le supplenze: (a) se nel caso 1 la scuola preferisce escluderlo del tutto invece di proporlo per
ultimo tra chi non costa; (b) se nel caso 2 vale anche per un'assenza di poche ore (oggi basta
l'assenza in quell'ora, entrate e uscite comprese) e se un PEI di un anno precedente basti a dire che
lo studente è seguito (oggi sì: il PEI dell'anno può non essere ancora approvato a inizio anno);
(c) se, assente il docente di sostegno, l'ora vada coperta anche quando il curricolare è in classe.

## 2026-10-30 — Gli strumenti a sé entrano come sottomoduli git

**Decisione dell'umano.** Lo strumento delle verifiche e quello delle supplenze (`teachers-table`)
restano progetti a sé e il registro li richiama come sottomoduli in `tools/`, fissati a un commit.

**Perché.** La scuola li usa già da soli e continuano a cambiare: un sottomodulo lascia a ciascuno la
sua storia e le sue regole e permette di vedere le novità con un aggiornamento e una differenza.
`tools/` è fuori da Biome, dal controllo dei percorsi nei documenti, dai livelli e dal workspace pnpm.
**Alternative scartate.** Subtree (le modifiche dell'originale andrebbero riportate a mano) e fusione
nel monorepo (teachers-table va prima sostituito dalla pagina delle supplenze del registro).
**Da fare.** `teachers-table` non ha ancora un repository remoto; la CI dovrà poter leggere i
sottomoduli privati (chiave di deploy) quando il registro sarà su GitHub.


## 2026-11-03 — Budget del MOF: importi fissi, variazioni motivate, mai oltre il budget

COMP-1. Un'assegnazione del MOF si registra una volta con l'importo comunicato dal Ministero, in
centesimi di **lordo dipendente**; non si modifica mai: cambia con **variazioni** motivate, in più o
in meno, che si annullano come ogni atto. Le voci della contrattazione stanno su un'assegnazione, a
ore (ore intere × tariffa, il prodotto è controllato anche dal database) o forfait. Una voce, una
variazione in meno o l'annullamento di una variazione in più che porterebbero il ripartito sopra il
budget sono rifiutati (`over_budget`): prima una variazione motivata. La riga dell'assegnazione si
blocca (`FOR UPDATE`) perché due voci scritte insieme non superino il budget.

Il lordo Stato si calcola, non si salva: lordo dipendente × 1,327 (24,20% di contributi e 8,50% di
IRAP). Le tariffe orarie proposte si possono cambiare su ogni voce. Nuova capacità
`compensation.manage`, a DS e DSGA. Impegnato (nomine accettate) e liquidato arrivano con COMP-2 e
COMP-3, come campi aggiunti alla risposta.

**Verificato il 4/11** (l'umano non ha un DSGA a disposizione: controllato sulle fonti):
- coefficiente 1,327: è il rapporto tra le colonne «lordo Stato» e «lordo dipendente» nelle relazioni
  tecnico-finanziarie dei contratti integrativi pubblicati dalle scuole (per esempio FIS 2024/25
  44.823,62 / 33.778,16 = 1,327; ore eccedenti 2.698,48 / 2.033,52 = 1,327);
- tariffe: quelle del CCNL 2007 (17,50 / 35 €) erano superate. Dal 1/1/2024 la tabella E1.6 del CCNL
  Istruzione e ricerca 2019-21 le alza del 10%: docenti 38,50 € (insegnamento), 19,25 € (non di
  insegnamento), 55 € (corsi di recupero); ATA, ore diurne, collaboratori e operatori 13,75 €,
  assistenti 15,95 €, funzionari ed EQ (DSGA) 20,35 €; notturne o festive e notturne e festive più
  alte, da scrivere sulla voce. Corrette in `CCNL_HOURLY_RATES_CENTS`;
- voci del MOF: FIS, funzioni strumentali, incarichi specifici ATA, ore eccedenti per la
  sostituzione dei colleghi, attività complementari di educazione fisica, aree a rischio e a forte
  processo immigratorio, valorizzazione del personale (intesa MIM-sindacati annuale, CCNI FMOF).
  L'indennità di direzione del DSGA e del sostituto si accantona dal FIS: si registra come voce del
  FIS, non come assegnazione a parte;
- restano interi: le ore della contrattazione sono ore intere nelle tabelle delle scuole.

## 2026-11-03 — Nomine: il DS firma, la persona risponde una volta, il budget si impegna all'accettazione

COMP-2. Una nomina sta su una **voce** della contrattazione (`compensation_lines`): il compenso
previsto non porta mai le nomine di una voce oltre il suo importo (`over_line`), contando quelle
emesse e accettate, non le rifiutate né le revocate. **Impegnato** = nomine accettate, mostrato nel
budget per voce, assegnazione e totale. La nomina si protocolla in uscita (titolario VII.6),
riservata alla persona, una registrazione per persona anche quando il DS ne emette molte insieme;
la notifica usa il tipo nuovo `appointment`. La persona accetta o rifiuta con motivo, una volta,
entro la scadenza (un trigger lo garantisce anche nel database); accettando, se la nomina ha un tipo
di incarico, l'incarico entra nell'organigramma con le date della nomina, e la revoca lo annulla.
Gli incarichi che vogliono un plesso o una classe (responsabile di plesso, tutor PCTO) restano
dall'organigramma. Nuova capacità `appointments.issue`, solo al dirigente, che firma; il DSGA vede
le nomine. La firma digitale del documento della nomina arriva con DOC-* (gestione documentale): oggi
il protocollo e l'autore registrato fanno da firma, come per le decisioni dello sportello.

**Deciso il 4/11** (senza un DS a disposizione, con il criterio più prudente): la scadenza resta,
perché il budget non può restare promesso a lungo; una nomina scaduta senza risposta resta «da
accettare» finché il DS non la revoca, così nessun atto cambia da solo; il rifiuto è motivato, perché
il DS deve poter riassegnare l'incarico sapendo perché. Si rivede se una scuola chiede altro.

## 2026-11-04 — Rendiconto e liquidazione delle nomine

COMP-3. Chi ha accettato una nomina la rendiconta quando l'incarico è cominciato: a ore dichiara le
ore svolte, sempre scrive le attività; spetta al massimo il compenso della nomina (ore svolte oltre
quelle nominate non si pagano). Il **dirigente** verifica: approva quanto spetta o meno, con una
nota, oppure rimanda il rendiconto con una nota obbligatoria, e la persona ne scrive uno nuovo (il
rimandato resta). Il **DSGA** registra il pagamento dei rendiconti approvati, anche molti insieme,
con data e riferimento (per esempio il cedolino unico), e scarica il prospetto CSV per persona e voce
con lordo dipendente e lordo Stato. Il budget mostra il **pagato** accanto all'impegnato. Il formato
per caricare i compensi su NoiPA resta a INT-1; la precompilazione delle ore da ciò che il registro
sa è COMP-4.

## 2026-11-04 — Fascicolo del personale: righe con validità e fascicolo nel protocollo

PERS-8. Lo stato giuridico (qualifica, rapporto, classe di concorso, ore, part time, plesso, presa di
servizio, cessazione con motivo) sta nelle righe di `staff_contracts`, con colonne nuove e facoltative:
una variazione è una riga nuova dalla sua data, una riga sbagliata si annulla con motivo, la storia
resta tutta. I **documenti** sono quelli del protocollo: il fascicolo personale è un fascicolo del
protocollo (titolario VII, «Personale») legato alla persona (`protocol_files.staff_user_id`, uno per
persona); aperto quello, le domande dello sportello, le decisioni e le nomine vi entrano da sole, gli
altri documenti si fascicolano dal protocollo. La persona legge il proprio fascicolo; gli atti
riservati ad altri compaiono come «Riservato». **Verificato il 4/11** sulle fonti: il CCNL Istruzione e ricerca 2019-21 (firmato il 18/1/2024)
riordina gli ATA in quattro aree: collaboratori (collaboratore scolastico), operatori (operatore
scolastico, attivo dal 2027/28; operatore dei servizi agrari, l'ex addetto alle aziende agrarie),
assistenti (amministrativo, tecnico, cuoco, guardarobiere, infermiere), funzionari ed elevata
qualificazione (DSGA e funzionari). Aggiunti `school_operator` e `officer` (migrazione 0133);
`farm_worker` resta come valore e si mostra «Operatore dei servizi agrari». Il fascicolo personale
sta nel titolo VII «Personale» del titolario. Da rivedere a ogni CCNL nuovo.

## 2026-11-04 — Generatore dell'orario: scheletro della classe e scambi dentro la classe

ORA-1 (piano: `docs/plans/2026-11-04-generatore-orario.md`). Il motore fissa prima quante ore fa
ogni classe ogni giorno (scheletro, sempre dalla prima ora, giornate lunghe sui pomeriggi) e poi
cerca solo scambi fra due ore della stessa classe: le ore della classe e l'assenza di buchi per gli
studenti valgono per costruzione, la ricerca lavora solo su docenti, aule e preferenze. Scelto
contro un risolutore di vincoli esterno (ILP o CP-SAT): niente dipendenze né servizi, gira nel
worker in pochi secondi, deterministico a parità di seme, spiegabile. Il profilo della scuola dà i
pesi predefiniti (i tecnici, i professionali e gli artistici pesano molto i blocchi di laboratorio),
la scuola li può cambiare; i desiderata pesano solo se la scuola li accoglie. Prima di generare il
motore controlla ciò che è impossibile in partenza (ore che non entrano nella settimana, docenti
oltre le ore disponibili, aule insufficienti per l'insieme di lezioni che le usano).

## 2026-11-07 — Dati del generatore dell'orario: piani riscritti sul posto, fuori da `teachings`

ORA-2. Settimana dell'anno (`timetable_settings`), ore delle cattedre (`teaching_loads`) e ore assenti
e desiderata dei docenti (`teacher_timetable_terms`) stanno in tabelle loro, non in colonne nuove di
`teachings`: sono dati per preparare l'orario, cambiano molte volte mentre la commissione lavora e
non sono atti. Si riscrivono sul posto (grant UPDATE solo sulle colonne del piano, niente DELETE) e
ogni salvataggio va in `audit_log` con i valori. L'orario in vigore resta in `timetable_entries`, con
la sua storia: lo scrive solo la pubblicazione (ORA-4). Il sostegno non ha ore nel generatore
(`support_not_generated`): segue gli studenti. Le aule ammesse sono un array di id di `resources`
controllato dall'API (laboratorio, palestra, aula, non annullate): non serve una tabella di legame
per un elenco che si legge sempre intero. Ore assenti e desiderata si scrivono solo dopo la
settimana (`settings_required`), così si controllano sui giorni e sulle ore vere della scuola.

## 2026-11-07 — Bozze dell'orario: ingresso fotografato, generate dal worker

ORA-3. Una bozza salva l'**ingresso** del generatore costruito dai dati al momento della richiesta
(`prepareSolverInput` in `packages/domain/src/timetable-drafts.ts`) con il seme: si rigenera uguale
anche se nel frattempo i dati cambiano, e due bozze si confrontano per i costi. La compresenza
`lab_codocent` diventa una lezione con i due docenti e il laboratorio, tolta dalle ore della
cattedra curricolare della stessa classe e materia; le ore rimaste al curricolare sono in aula. La
genera il **worker** (secondi di calcolo, fuori dalla richiesta HTTP): la prende con `FOR UPDATE
SKIP LOCKED` e la segna «in corso» in una transazione breve, calcola senza tenere blocchi e scrive
il risultato in un'altra. Chiede la bozza solo chi ha `presidenza`; la vedono anche gli uffici. Il
resoconto (problemi dei dati, regole violate) è tradotto in italiano alla lettura, con i nomi di
oggi. **Da fare:** una bozza rimasta «in corso» perché il worker si è fermato non torna in coda da
sola (va aggiunto un tempo massimo, con ORA-4).

## 2026-11-07 — Pubblicare una bozza: l'orario vecchio si chiude, non si riscrive

ORA-4, parte API. `POST timetable-generator/drafts/:id/publish` con una data: per le classi della
bozza le ore ancora aperte quel giorno finiscono il giorno prima (`valid_to`), le nuove partono da
quel giorno fino alla fine dell'anno; la bozza ricorda da quando e chi l'ha pubblicata. Si rifiuta
una bozza non generata o con regole rigide violate, una data fuori dall'anno, una classe che ha già
un orario che comincia da quella data o dopo (non si accorcia un orario futuro) e un docente che alla
stessa ora ha lezione in una classe rimasta fuori dal generatore. **Limite:** `timetable_entries` non
ha l'aula, quindi le aule della bozza non passano all'orario in vigore (una colonna da aggiungere
quando servirà la vista per aula dell'orario pubblicato).

## 2026-11-07 — Avviso al supplente: subito, anche per email, senza dettagli

SUB-1. Quando la presidenza sceglie il supplente (dal cruscotto o con `POST substitutions`) parte la
notifica `substitution`. È il primo tipo che di **default** arriva subito anche per email
(`KIND_DEFAULT_MODES` in `packages/domain/src/notifications.ts`): una supplenza è spesso per la
stessa mattina e il riepilogo serale arriverebbe tardi; la persona può cambiarlo nelle preferenze.
Come per le altre notifiche il messaggio dice solo «Una supplenza da fare» e rimanda al registro:
giorno, ora e classe stanno dietro l'accesso, il motivo dell'assenza non compare mai. Il supplente
dà la **presa visione** (`POST substitutions/:id/seen`, una volta, solo lui) da «Oggi», dove le sue
supplenze dei prossimi sette giorni stanno in cima; il cruscotto mostra «Vista» o «Non ancora vista».
L'aula non c'è: l'orario non la registra ancora (decisione del 7/11 sul generatore).

## 2026-11-07 — Ore a disposizione con il tipo e cruscotto per plesso

SUB-4. `staff_availability` ha il **tipo** (`disposal`, `enhancement` = potenziamento, `project` con
una nota, `support_disposal` = l'ora «D» del sostegno). Fra i disponibili il cruscotto propone prima
l'ora «D», poi la disposizione semplice, poi il potenziamento, per ultimo il progetto, che
interrompe un'attività: è l'ordine di `teachers-table` (30/10) per la «D» e una nostra scelta per il
resto. Superata l'8/11: tipi e ordine li sceglie la scuola (voce dell'8/11). Il cruscotto si
apre su un **plesso** (`campusId`): le ore delle sue classi e i docenti che ci hanno almeno una
classe o non ne hanno nessuna, come `docentiDelPlesso` di `teachers-table`, ma dal `campusId` della
classe e non dalla lettera della sezione. Chi insegna in più plessi e non ha lezione accanto
all'ora ha il motivo «verifica la sede». Anticipi, entrate posticipate e uscite anticipate passano
alla scheda SUB-6: toccano le uscite della classe e l'avviso alle famiglie. Il 7/11 l'umano ha deciso: le famiglie si avvisano tramite il registro elettronico (notifica e presa visione).

## 2026-11-07 — Il compositore delle verifiche si collega al registro (PRV-2)

L'umano ha scelto il collegamento diretto fra «Correggi» e il registro, invece del file, a una
condizione: allo studente e alla famiglia arriva solo il voto finale. Il compositore entra con
l'accesso del docente (OAuth con PKCE, permessi stretti, revocabile) e manda proposte di voto, che
diventano voti solo con la conferma del docente. Punti e correzioni restano al docente.

## 2026-11-08 — Niente scelte della scuola fisse nel codice: il cruscotto delle supplenze si configura

L'umano, l'8/11: «non devi fare niente di hardcodato, questa deve essere una repo utilizzabile da
chiunque vuole codare per la scuola». Supera la voce del 7/11 sulle ore a disposizione con il tipo.

- **Tipi di ora a disposizione della scuola** (`availability_types`, `avt_`): la presidenza li
  nomina, li mette in ordine, li rinomina, li mette fuori uso. Il registro suggerisce quattro tipi
  («Ora «D» del sostegno», «A disposizione», «Potenziamento», «Progetto») solo se la scuola li
  chiede (`POST availability-types/suggested`). Un'ora senza tipo, o con un tipo fuori uso, vale
  dopo tutte quelle con tipo. La colonna `kind` del 7/11 resta per le righe vecchie e non conta
  più; i campi `kind` e `availableKind` dell'API escono (mai pubblicati) e i motivi `enhancement`,
  `project`, `support_disposal` non si danno più.
- **Criteri del cruscotto della scuola** (`schools.cover_criteria`, `GET/POST school/cover-settings`):
  `COVER_CRITERIA` del dominio dice solo cosa il registro sa confrontare; quali criteri contano e in
  che ordine li sceglie la presidenza. `rankCandidates` li riceve come parametro; a parità su tutto
  decide l'id, così l'elenco non cambia da solo. L'ordine predefinito è quello di `teachers-table`,
  da cui siamo partiti.
- Regola per chi scrive codice: prima di fissare un ordine, una categoria o una soglia, chiedersi
  se un'altra scuola potrebbe sceglierla diversamente; se sì, è un parametro della scuola con un
  valore iniziale. La revisione dell'8/11 ha trovato altre 11 scelte fisse: schede `CONF-1`…`CONF-10`, più REG-6 (i tipi di verifica che contano), che c'era già.

## 2026-11-08 — Chi decide ferie e permessi lo sceglie la scuola (CONF-1)

Fino a oggi le domande dello sportello del personale andavano sempre al DSGA per gli ATA e al
dirigente per docenti e DSGA. Il CCNL 2006-09 (art. 13, c. 11) fa però concedere le ferie ATA
al dirigente sentito il DSGA, e la delega del dirigente al vicario (D.Lgs. 165/2001, art. 25,
c. 5) è una scelta della scuola. Ora sono parametri della scuola (`schools.staff_ata_decider`
`dsga`|`principal`, `staff_teacher_decider` `principal`|`deputy`, `staff_dsga_roles`), con
predefinito il comportamento di prima; ogni modifica va in `audit_log`
(`school.staff_decider_settings`). `staffRequestDecider(roles, policy)` li riceve come parametro.
Chi decide resta fissato sulla domanda alla presentazione: cambiare la scelta non sposta le domande
già presentate. Con la delega le domande dei docenti aspettano il vicario (`decider_role =
vice_principal`, deciso da chi ha il ruolo effettivo di vicario); il dirigente può sempre deciderle
(la delega non gli toglie il potere) e il vicario non decide le proprie, che vanno al dirigente.

- **Le cambia solo il dirigente**, non tutta la presidenza: la delega è un atto suo, e il vicario
  non deve potersela dare da solo né un collaboratore spostare chi decide gli ATA. Per questo un
  gruppo di `criteria.ts` può restringere chi lo scrive (`writers`, predefinito la presidenza);
  `STAFF_DECIDERS` ha `writers: ['principal']`. Nella web il blocco «Chi decide ferie e permessi»
  si modifica solo con il ruolo di dirigente.
- La delega datata e protocollata di PERS-5 resta da fare e potrà sostituire o affiancare questa
  scelta permanente.

## 2026-11-08 — La soglia «vicino al limite di assenze» la sceglie la scuola (CONF-2)

**Contesto.** Il registro segnalava uno studente «vicino al limite» quando aveva fatto l'80%
delle assenze consentite (`DEFAULT_ATTENDANCE_OPTIONS.warningShare`), fisso nel codice: il
segnale arriva al docente, alla famiglia e nelle statistiche, e una scuola può volerlo prima o dopo.

**Decisione.** Colonna `schools.attendance_warning_share` (numeric, maggiore di 0 e al più 1,
predefinito 0,80) nel gruppo `RISK` (`GET/POST school/risk-settings`, campo
`attendanceWarningShare`), letta da `yearValidity` e passata ad `attendanceValidity`. La cambia la
presidenza da «Parametri della scuola»; ogni modifica è in `audit_log` (`school.risk_settings`).
I 3/4 di frequenza restano una costante: sono di legge (DPR 122/2009, art. 14, c. 7).
Migrazioni 0145-0146.

**Compatibilità.** Nel corpo del `POST` il campo è facoltativo: un client che non lo manda lascia
la soglia della scuola com'è. Nella risposta c'è sempre.

## 2026-11-08 — Le notifiche di chi non ha scelto le decide la scuola (CONF-3)

**Contesto.** Fino a oggi il modo di una notifica era la scelta della persona o, in mancanza, una
costante del registro (push subito, email nel riepilogo; la supplenza subito su entrambi). Una
scuola però può volere, per esempio, che assenze e ritardi arrivino subito alle famiglie per email.

**Decisione.** L'ordine è: la scelta della persona, poi quella della scuola
(`school_notification_defaults`, una riga per tipo e canale, con RLS), poi il suggerimento del
registro. `effectiveMode` e `preferenceMatrix` ricevono la scelta della scuola come parametro; le
costanti restano solo come suggerimento iniziale (`registerDefaultMode`). La presidenza la cambia da
«Parametri della scuola» con `POST school/notification-defaults`; ogni modifica finisce in
`audit_log` (`school.notification_defaults`). L'invito non è una scelta e resta fuori. Le righe si
cambiano, non si cancellano: per tornare al suggerimento si salva il modo suggerito. Una scuola che
ha salvato un modo lo tiene anche se il suggerimento del registro cambia. Migrazioni 0147-0148.

## 2026-11-08 — Chi pubblica le comunicazioni lo sceglie la scuola (CONF-4)

`mayPublish(scope, publisher, policy)` riceve la `PublishPolicy` della scuola, una regola per
ambito: scuola `admin` | `staff`; plesso `admin` | `site_head` (il referente di quel plesso,
incarico `site_head` dell'organigramma in vigore oggi) | `staff`; classe `admin` | `coordinator`
(il coordinatore della classe, come `isClassCoordinator`) | `class_teachers`; persone `admin` |
`staff`. Presidenza e segreteria possono sempre, le famiglie e gli studenti mai, qualunque sia la
regola. Il predefinito è la regola di prima (scuola e plesso solo l'amministrazione, classe i suoi
docenti, persone il personale). Quattro colonne `publish_*_rule` su `schools` (gruppo
`COMMUNICATIONS` di `criteria.ts`, `GET`/`POST school/communication-settings`), cambiate dalla
presidenza nei Parametri; ogni modifica in `audit_log` (`school.communication_settings`). Un valore
che il registro non conosce più si legge come `admin`: la regola più stretta, mai una più larga.
Nuovi codici di rifiuto, solo aggiunti: `site_head_required`, `class_coordinator_required`. La
schermata «Nuova comunicazione» offre al personale gli ambiti la cui regola non è `admin`; chi sia
il referente o il coordinatore lo decide l'API. Migrazioni 0149-0150.

## 2026-11-08 — Le categorie di nota sono della scuola (CONF-5)

Note di merito, compiti o materiale mancanti, annotazioni solo informative: ogni scuola usa
categorie sue. Tabella per scuola `note_categories` (nome, tipo di base, «conta come
disciplinare», «visibile alle famiglie» come valore iniziale, ordine), con RLS; si cambia, si
riordina, si mette fuori uso, non si cancella, e ogni modifica finisce in `audit_log`. Il `kind`
della nota resta il valore stabile dell'API, ricavato dalla categoria (un `kind` diverso da quello
della categoria è rifiutato, `note_kind_mismatch`); il tipo di base di una categoria non si cambia,
così le note già scritte conservano il loro. Statistiche (rischio di abbandono) e provvedimenti
disciplinari guardano «la nota conta come disciplinare» (`countsAsDisciplinary` del dominio): la
categoria se c'è, altrimenti il `kind`. Le note di prima restano senza categoria e contano come
prima. Predefinito: nessuna categoria; le due di oggi solo se la presidenza le chiede
(`POST note-categories/suggested`). I client che mandano solo `kind` continuano a funzionare. Se
la nuova nota non riesce a leggere le categorie della scuola mostra l'errore e non registra: non
ripiega sui due tipi, che salterebbero la scelta della scuola. Migrazioni 0151-0152.

## 2026-11-08 — Accompagnatori in più per gli studenti con disabilità: scelta della scuola (CONF-6)

Il registro chiedeva un accompagnatore in più per ogni partecipante con PEI, con un «da
verificare» nel codice: la C.M. 291/1992 art. 8.2 chiede di designare un accompagnatore
qualificato, non un rapporto fisso. Ora è `schools.trip_disability_companion_ratio` (studenti con
disabilità per accompagnatore in più; vuoto = nessuno in automatico, la presidenza designa chi
va), nel gruppo `ORGANISATION` (`/school/organisation-settings`, campo
`tripDisabilityCompanionRatio`, facoltativo in scrittura per non rompere i client che non lo
mandano). Predefinito 1, cioè il comportamento di prima. `checkTripApproval` la riceve in
`ApprovalDraft.disabilityCompanionRatio`. La cambia la presidenza da «Parametri della scuola»,
ogni modifica in `audit_log` (`school.organisation_settings`). Migrazioni 0153-0154.

## 2026-11-08 — Giorni di pubblicazione all'albo: li sceglie la scuola, per tipo di atto (CONF-7)

Il regolamento dell'albo di ogni scuola fissa per quanti giorni resta pubblicato un atto, e può
distinguere bandi, graduatorie, decreti. Prima il registro aveva 15 giorni fissi nel codice
(`DEFAULT_PUBLICATION_DAYS`) e si potevano cambiare solo atto per atto. Ora i giorni per tipo
sono un parametro della scuola: colonna jsonb `schools.albo_publication_days` (gruppo `ALBO` di
`criteria.ts`, `GET`/`POST school/albo-settings`), scritta dalla presidenza con una riga in
`audit_log`, letta dal personale. La costante resta solo come valore iniziale: un tipo che la
scuola non ha mai impostato, o un valore salvato non più valido, vale 15. Chi pubblica può
ancora indicare i giorni del singolo atto, che prevalgono. Una colonna jsonb e non una tabella:
sono sei numeri, letti a ogni pubblicazione con la riga della scuola, e un tipo di atto nuovo
non richiede di riscrivere i dati (vale il valore iniziale finché la scuola non sceglie).
Migrazioni 0155-0156.

## 2026-11-08 — Quali registri delle delibere legge tutto il personale lo sceglie la scuola (CONF-8)

Il registro delle delibere di collegio dei docenti, consiglio d'istituto e giunta esecutiva lo
leggeva tutto il personale per regola fissa nel codice; gli altri organi solo i componenti e la
segreteria. Di legge c'è solo la pubblicità all'albo degli atti del consiglio d'istituto
(D.Lgs. 297/1994, art. 43): il resto è una scelta della scuola. Ora è
`schools.public_register_body_kinds` nel gruppo `DELIBERATIONS` (`publicRegisterFor` di
`/school/deliberation-settings`), con quei tre organi come predefinito; la presidenza la cambia
da «Parametri della scuola» e ogni modifica va in `audit_log`. La segreteria (amministrazione)
legge comunque tutti i registri. Il campo è facoltativo in scrittura: un client che non lo conosce
non cancella la scelta. Il GLO resta sempre fuori dalla scelta: i suoi atti riguardano la
disabilità di un solo studente (D.I. 182/2020, GDPR art. 9), quindi il contratto lo rifiuta
(400), il dominio (`isPublicRegister`) non lo apre mai e un vincolo del database lo esclude.
Migrazioni 0157-0158.

## 2026-11-08 — Il preavviso di convocazione si sceglie per tipo di organo (CONF-9)

Un solo preavviso per la scuola non bastava: i regolamenti ne fissano spesso uno per organo
(sette giorni per il consiglio d'istituto, cinque per il collegio, meno per i consigli di
classe). La scuola tiene il suo preavviso (`schools.convocation_notice_days`) e ne aggiunge uno
per tipo di organo dove il regolamento ne fissa un altro (`schools.convocation_notice_by_kind`,
una mappa `{"school_council": 7}`); un tipo assente usa quello della scuola. Scartata la colonna
`collegial_bodies.notice_days`: andrebbe ripetuta su ogni consiglio di classe di ogni anno. Il
dominio sceglie il preavviso (`noticeDaysFor`) e lo passa a `checkConvocation`; la presidenza lo
cambia in «Parametri della scuola» (`GET/POST school/convocation-settings`), ogni modifica in
`audit_log` (`school.convocation_settings`). Un tipo che il registro non conosce più si ignora.
Migrazioni 0159-0160.

## 2026-11-08 — Il verbale dello scrutinio è un documento della scuola (CONF-10)

Gli esiti dello scrutinio sono di legge e restano valori enumerati fissi (`FINAL_OUTCOMES`); la
formulazione del verbale invece è della scuola. Ogni scuola ha un modello con segnaposto
(`{className}`, `{schoolYear}`, `{periodName}`, `{date}`, `{students}`) e le parole di ogni esito,
di «da deliberare» e di «carenze» (`schools.scrutiny_minutes_template`,
`schools.scrutiny_minutes_labels`); la presidenza li cambia in «Parametri della scuola», ogni
modifica va in `audit_log` (`school.scrutiny_minutes_settings`). Colonne vuote = la proposta del
registro, che è il testo di prima: chi non sceglie segue i miglioramenti futuri della proposta.
Un segnaposto sconosciuto è rifiutato (resterebbe nel testo) e `{students}` è obbligatorio
(il verbale di uno scrutinio è prima di tutto i suoi esiti). I segnaposto si riempiono in un solo
passaggio: un nome con le graffe resta com'è. Un'etichetta che il registro aggiungerà in futuro e
la scuola non ha scelto prende la proposta del registro. La bozza resta una bozza: il consiglio la
corregge e la approva come prima. Migrazioni 0161-0162.

## 2026-11-08 — Verifiche: i tipi che contano li sceglie la scuola, le verifiche di gruppo contano per studente (REG-6)

Quali tipi di verifica contano nei limiti al giorno e alla settimana è una scelta della scuola
(`schools.counted_assessment_kinds`, `GET`/`POST /school/assessment-settings`, presidenza, in
«Parametri della scuola»); il valore iniziale è «tutti i tipi», cioè il comportamento di prima.
Una verifica di un altro tipo si programma sempre. Si sceglie l'elenco dei tipi che contano, non
di quelli esclusi: almeno uno, perché i limiti li fissa la delibera del collegio
(`POST /school/assessment-limits`) e non si devono poter spegnere da qui. I limiti restano con la
delibera: `assessment-settings` accetta solo `countedKinds` (campi in più si ignorano).
Una verifica può essere di un gruppo (`assessments.study_group_id`, `POST /assessments` con
`studyGroupId`): `checkAssessmentLoad` conta per studente, le verifiche di classe pesano su tutti,
quelle di gruppo solo sui membri del gruppo iscritti alla classe quel giorno; il conteggio
riportato è quello dello studente più carico. Il gruppo deve avere studenti della classe
(`study_group_not_in_class`, 422). Il gruppo di una verifica non si cambia: si annulla e si rifà
(nessun `GRANT UPDATE` su `study_group_id`). Migrazioni 0163-0164.

## 2026-11-08 — Anticipi, entrate posticipate e uscite anticipate (SUB-6)

- **Un anticipo è una supplenza** (`substitutions.kind = 'anticipation'`, `moved_slot`): chi ha
  l'ultima ora di lezione della classe quel giorno ed è libero adesso la fa nell'ora scoperta; la
  classe esce prima di quell'ultima ora, con un'annotazione `early_exit` del registro di classe
  (`class_event_id`). Annullare la supplenza annulla l'uscita e ritira l'avviso; l'uscita di un
  anticipo non si annulla da sola (`class_event_of_anticipation`). Così il supplente firma l'ora
  come ogni supplenza e il foglio firme lo dice («anticipo»). Si anticipa solo in un'ora in cui la
  classe è a scuola (`class_away`).
- **Entrata posticipata e uscita anticipata sono annotazioni della classe** (`class_events`
  `late_entry`/`early_exit`, sempre con le ore), non supplenze: l'ora si risolve senza supplente,
  chi era in compresenza diventa libero (l'ora vale «fuori» come un'uscita didattica), le ore non
  sono da firmare. Si propongono solo per la prima ora della classe (o quella dopo le ore già
  posticipate) e l'ultima (o quella prima delle ore già anticipate).
- **Si annulla solo la più esterna** (revisione): entrate e uscite si costruiscono una sull'altra,
  quindi si toglie solo l'entrata più tarda o l'uscita più presto della giornata
  (`class_change_not_outermost`, 422), anche quando è l'uscita di un anticipo; altrimenti la classe
  entrerebbe, uscirebbe e rientrerebbe. Se ne restano altre, le famiglie ricevono un nuovo avviso
  con l'ora che ora vale (quella appena restituita) e il collegamento all'avviso passa
  all'annotazione rimasta più esterna (`GRANT UPDATE (notice_id) ON class_events`: è un
  collegamento all'avviso in vigore, non il contenuto dell'atto).
- **Nel cruscotto gli anticipi sono un gruppo a parte** («Senza supplente»), sotto i disponibili: non
  contano per «contesa» né per «nessuno disponibile». Chi ha anticipato non si propone nell'ora
  lasciata, e nemmeno vi si può assegnare (`substitute_busy`) o anticipare.
- **Avviso alle famiglie tramite il registro** (deciso dall'umano il 7/11): appena la presidenza
  conferma, una comunicazione alla classe (famiglie e studenti) con presa visione, scritta dal
  dominio (`classChangeNotice`: classe, giorno, ora; mai il docente né il motivo); un nuovo avviso
  dello stesso tipo ritira il precedente della giornata.
- **Niente di fisso**: la scuola sceglie se usare anticipi, entrate posticipate, uscite anticipate e
  l'avviso alle famiglie (`schools.cover_*`, `GET/POST school/cover-options-settings`, blocco «Ore
  senza supplente» in `/segreteria/supplenze`); in partenza tutto acceso, come lo strumento della
  scuola. Migrazioni 0165-0166.

## 2026-11-08 — La palette trova le classi anche con il nome corto (UI-2)

- I comandi ⌘K di ogni classe hanno come parola chiave anno e sezione attaccati («4B»), perché è
  così che i docenti scrivono la classe; il nome mostrato resta «4ª B».

## 2026-11-08 — Ritocchi a mano e ore bloccate nella bozza dell'orario (ORA-4)

- La presidenza sposta un'ora scambiandola con un'altra della **stessa classe**: così le ore di
  ogni classe non cambiano mai, come nella ricerca del motore. Lo scambio si rifiuta se rompe una
  regola rigida che la bozza non rompeva già (docente in due classi, ore in cui non c'è, massimo al
  giorno, aule, massimo della materia al giorno), con le regole scritte come nel resoconto; le
  preferenze possono peggiorare e i costi si ricontano.
- Il controllo è il motore stesso: `solveTimetable` con tutte le ore fisse e zero mosse
  (`evaluateTimetable`), niente seconda copia delle regole. Le aule della bozza si riabbinano ora
  per ora dopo ogni scambio.
- Le ore bloccate sono celle di una classe (giorno, ora) salvate sulla bozza; «Rigenera» crea una
  bozza nuova dai dati di oggi e passa al motore le lezioni di quelle celle come collocazioni fisse
  (`fixed`), riconoscendo la lezione dalle stesse cattedre. Un'ora bloccata la cui lezione non c'è
  più, o fuori dalla nuova settimana, si rifiuta prima di mettere in coda, con il motivo.
- Una bozza pubblicata non si ritocca: si rigenera e si pubblica la nuova. La bozza ritoccata
  riscrive il suo `result` (è un piano, non un atto): ogni scambio è in `audit_log`.
- Una bozza «in corso» da oltre 10 minuti (una bozza da 5 000 000 di mosse ne chiede meno di uno)
  torna in coda al giro dopo del worker: è un parametro tecnico del worker (`STALE_DRAFT_MS`), non
  una scelta della scuola. Migrazioni 0167-0168.
- Gli e2e della web non hanno un worker acceso: generano le bozze con un giro a comando
  (`apps/api/src/scripts/generate-drafts.ts`, `drafts:once`, solo database locali).

## 2026-11-08 — La prova della verifica: riservata fino a dopo la verifica, poi la mostra il docente (PRV-1)

- Il file della prova fatta con il compositore (`.json` di «Scarica», PDF della stampa, Word) si
  allega alla verifica programmata come allegato `assessment`, anche più file (completa e
  semplificata).
- Prima che il docente la mostri la leggono solo il docente della verifica e la presidenza
  (capacità `presidenza`), non la segreteria né gli altri docenti; studenti e famiglie mai, perché
  la prova non deve uscire prima del giorno.
- Il docente (o la presidenza) la mostra alla classe una volta (`assessments.papers_released_at`/
  `_by`, in `audit_log`), non si ritorna indietro: un file si può sempre ritirare. Il rilascio è un
  atto anche nel database: il trigger `registro_guard_papers_release` (0170) rifiuta di riscriverlo
  o di toglierlo, non solo il servizio.
- Da quando si può mostrare e se i colleghi della classe la leggono prima sono scelte della scuola
  (`schools.assessment_paper_release`, all'inizio `day_after`; `assessment_paper_class_teachers_read`,
  all'inizio no), nel blocco «Prove delle verifiche» dei Parametri.
- Il `.json` è riconosciuto dal nome e dal contenuto (testo UTF-8 che è un oggetto JSON) ed è
  ammesso solo per la prova, non per gli altri atti. Le regole stanno in
  `packages/domain/src/assessment-papers.ts`; il compositore (`tools/verifiche`) resta a sé.
- L'agenda della famiglia elenca le prove mostrate fino a un anno indietro (l'intervallo più lungo
  di `GET /classes/:id/agenda`), non una finestra scelta nella web: le famiglie non leggono gli anni
  scolastici per partire dal primo giorno di quello in corso. Migrazioni 0169-0170.

## 2026-11-08 — Strumenti esterni: OAuth 2 con PKCE, proposte di voto, mai i punti alle famiglie (PRV-2)

- Il compositore di `tools/verifiche` (e ogni altro strumento della scuola che lavora nel browser)
  entra nel registro con l'accesso del docente: **OAuth 2 con codice e PKCE S256**, client pubblico
  senza segreto registrato dalla presidenza (`api_clients`, indirizzi di ritorno esatti, https o
  http solo su localhost). Il consenso è la pagina `/collega` della webapp (il docente vede lo
  strumento e i permessi); il codice vale un minuto e una volta, il token Bearer (solo l'hash nel
  database, con la scuola davanti per aprire la sua transazione) apre solo `/client/…` e non è una
  sessione. Due permessi soli: `assessments.read` (le verifiche del docente e i nomi dei loro
  studenti) e `grade_proposals.write`. Niente refresh token: finito il tempo il docente ricollega
  lo strumento.
- Ogni chiamata dello strumento è in `audit_log` con il docente come attore (`actorKind: 'human'`:
  decide lui, lo strumento non è un agente AI) e `clientId`/`grantId` nei dettagli.
- Quello che arriva è una **proposta** (`grade_proposals`): diventa voto solo con la conferma del
  docente della verifica, una per una o tutte insieme (solo quelle che ha sullo schermo), con il
  peso che sceglie come per un voto scritto a mano, e da lì è un atto come gli altri. Un voto per
  studente e verifica dallo strumento: finché quello confermato vale, un nuovo invio è rifiutato
  (`student_already_graded`); una verifica annullata non dà voti, le sue proposte si scartano.
- Punti e massimo restano nella proposta, letti solo dal docente e dalla presidenza; il voto non li
  ha e studenti e famiglie non hanno rotte verso le proposte (il test e2e lo controlla).
- Scelte della scuola, con il comportamento iniziale come default: durata dell'accesso
  (`client_token_minutes`, 480) e conservazione dei punti (`client_keep_points`, sì).
- Gli errori del token endpoint sono nella forma `ApiErrorSchema` (`invalid_grant`), non in quella
  di RFC 6749 § 5.2: il compositore è nostro e legge la forma del registro. Migrazioni 0171-0172.
- Da verificare: la durata dell'accesso con il DPO e il referente della sicurezza (ISO 27001); la
  conservazione dei punti nel registro dei trattamenti; la forma RFC degli errori se servirà un
  client OAuth generico; il CORS di `/client/…` e `/oauth/token` (oggi ogni origine senza
  credenziali, si potrebbe stringere agli indirizzi registrati); dichiarare come fornitore uno
  strumento che un giorno trattasse dati fuori dal browser.

## 2026-11-08 — L'argomento della lezione si corregge con traccia, entro i giorni scelti dalla scuola (REG-3)

Correggere sì: un refuso nell'argomento non deve costringere ad annullare la lezione. Corregge
solo chi ha una firma valida sull'ora (`not_your_lesson`, 403; anche la presidenza, che per
cambiare un atto di un altro lo annulla), solo un testo diverso (`topic_unchanged`, 422), solo
entro la finestra della scuola (`topic_correction_closed`, 422): `schools.topic_correction_days`,
0–30 giorni dopo la lezione, 0 all'inizio (solo il giorno della lezione, come chiedeva la scheda),
`GET`/`POST /school/register-settings`, presidenza, in «Parametri della scuola». Si corregge solo
l'argomento: compiti, materia, ora e firme restano atti che si annullano e si riscrivono.
L'atto non si perde: `lessons.topic` tiene il testo in vigore (così programma svolto, documenti e
scheda dello studente leggono come prima) e ogni testo sostituito resta in
`lesson_topic_revisions` (solo in aggiunta: testo precedente, chi, quando), restituito in
`topicHistory` dalla versione più vecchia; un trigger (`registro_guard_topic_revision`, migrazione
0174) rifiuta un nuovo argomento senza la sua versione precedente scritta nella stessa transazione
e ogni cambio su una lezione annullata. Il servizio blocca la riga della lezione (`FOR UPDATE`)
prima dei controlli: due correzioni insieme, o una correzione e un annullamento, si mettono in fila
e la seconda vede il risultato della prima, con i codici stabili. `topicCorrectableUntil` dice al
client fino a quando la correzione è aperta; decide sempre l'API. Ogni correzione è in `audit_log`
(`lesson.correct_topic`, con il testo prima e dopo). Da verificare: il massimo di 30 giorni è una
scelta prudente del registro, nessuna norma letta fissa un termine.

## 2026-11-08 — Deleghe datate del dirigente (PERS-5)

- **Una delega è un atto** (`principal_delegations`, `pdl_`): il dirigente, e solo lui, delega a
  una persona nominata un potere (`capability`, oggi `staff_requests.decide_teachers`) dal giorno al
  giorno, con il numero di protocollo dell'atto se c'è (D.Lgs. 165/2001, art. 25, c. 5). Non si
  modifica: si revoca annullandola con il motivo; ciò che il delegato ha deciso resta.
- **Integrata con CONF-1, non duplicata.** `schools.staff_teacher_decider = 'deputy'` resta la
  scelta stabile della scuola di instradare le domande dei docenti al vicario (fondamento
  `standing`); la delega datata vale per la persona e per il periodo, e raggiunge anche le domande
  dei docenti che aspettano il dirigente (fondamento `delegation`). Il dirigente conserva sempre il
  potere (`own`). Il dominio decide il fondamento (`staffDecisionGround`), l'API lo salva sulla
  domanda (`decision_ground`, `decision_delegation_id`), lo restituisce (`decidedBy`,
  `decisionGround`, una stringa: i client tollerano fondamenti nuovi) e lo scrive nel registro
  delle azioni («per delega»); l'oggetto del protocollo in uscita dice «per delega del dirigente
  scolastico».
- **La delega vale nel giorno della decisione** e solo se il delegato ha ancora un ruolo ammesso:
  un vicario che non è più vicario non decide con una delega vecchia. Anche `inForce` di
  `GET principal-delegations` segue la stessa regola, così la webapp non mostra «In vigore» una
  delega che la decisione rifiuterebbe. Copre le domande dei docenti, non quelle del DSGA né quelle
  degli ATA che la scuola manda al dirigente. Il delegato non decide mai le proprie
  (`own_request`).
- **Scelte della scuola** (gruppo `DELEGATIONS`, `GET`/`POST school/delegation-settings`, solo il
  dirigente): a chi si può delegare (`delegate_roles`, tra vicario e collaboratori del DS; all'inizio
  solo il vicario) e se l'atto vuole il numero di protocollo (`delegation_protocol_required`,
  all'inizio no). Migrazioni 0175-0176.
- **Da verificare.** L'art. 25, c. 5, parla di «docenti individuati» dal dirigente: se una scuola
  volesse delegare a un altro docente serve un valore in più in `DELEGATE_ROLES` (si aggiunge, non
  si rinomina). Con la scelta `deputy` il vicario decide anche senza atto datato (comportamento di
  CONF-1 mantenuto). Le domande che aspettano il dirigente non salvano se il richiedente era docente
  o ATA: si ricava dai ruoli nel giorno della decisione, e chi non ha più ruoli vale come docente.
  Altri poteri delegabili richiedono di allargare `principal_delegations_capability_check` con una
  migrazione.

## 2026-11-08 — Sportello del personale: chi riceve le notifiche (PERS-1)

Alla presentazione di una domanda (anche malattia e sciopero, che non si approvano ma servono per
le supplenze) la notifica `staff_request` va a chi la può decidere, secondo il `decider_role`
fissato sulla domanda: il DSGA, il dirigente, o il vicario per le domande delegate (scelta `deputy`
di CONF-1). Per una domanda di un docente che aspetta il dirigente, la riceve anche chi ha in quel
giorno una delega datata in vigore (PERS-5), perché la può decidere. Alla decisione va al
richiedente. La notifica porta solo l'id della domanda: mai il tipo (può rivelare salute o
sciopero) né l'esito, che restano dietro l'accesso; l'email dice solo «Una domanda allo sportello
del personale». Chi riceve una domanda delegata al vicario è una scelta della scuola: il dirigente
può sempre deciderla, ma molte scuole delegano proprio per non farlo avvisare;
`principalToldOfDelegated` in `/school/staff-decider-settings` (colonna
`schools.staff_principal_told_of_delegated`, `false` all'inizio), lo cambia solo il dirigente come
il resto della delega. Il modo (subito, riepilogo, mai) segue le preferenze della persona e i
predefiniti della scuola (CONF-3), come ogni tipo. Chi ha un ruolo «oggi» si conta sul giorno
italiano, come nelle altre ricerche dei ruoli, non sul `current_date` del server. Da verificare: se
le scuole vogliono avvisare anche il DSGA delle domande dei docenti decise o il richiedente al
ritiro; oggi no, sarebbe un'altra opzione dello stesso gruppo.

## 2026-11-08 — Gli allegati della domanda del personale sono riservati come la domanda (PERS-2)

Una domanda dello sportello del personale prende allegati (un'autocertificazione, un certificato:
il numero del certificato telematico non sempre basta) con il tipo `staff_request`, aggiunto in
fondo a `ATTACHMENT_OWNER_KINDS`. Il permesso sul file è il permesso sulla domanda, che è
protocollata come riservata: allega (e ritira) solo il richiedente, e solo finché la domanda
attende la decisione (`already_decided`, `request_withdrawn` dopo, lo stesso codice della
decisione e del ritiro); leggono il richiedente e chi la decide, con la stessa regola della
decisione: il ruolo fissato sulla domanda alla presentazione secondo la scelta della scuola
(CONF-1: dirigente, vicario o DSGA) e, per le domande dei docenti che aspettano il dirigente, chi
ha oggi una delega datata in vigore (PERS-5). La regola sta in `decisionGroundOf()` di
`apps/api/src/staff-requests/decider.ts`, usata da `decide()` e dagli allegati. Non legge la
segreteria, né gli altri docenti. Chi decide non ritira il file del richiedente. Nessun parametro
nuovo: chi vede gli allegati discende dalla scelta di chi decide, che è già della scuola. Da
verificare: documentare un permesso dopo la fruizione (il CCNL lo consente per alcuni permessi:
oggi si allega solo prima della decisione; sarebbe un parametro in `STAFF_LEAVE`, default «solo
prima»); l'ufficio del personale che legge gli allegati per il fascicolo (parametro con default
«no», da valutare con il DPO); un delegato la cui delega è scaduta non legge più gli allegati
delle domande che ha deciso.

## 2026-11-08 — Colloqui generali: un pomeriggio è un atto a sé, la regola la sceglie la scuola (MEE-2)

Un pomeriggio di colloqui generali è una riga di `meeting_days` e i suoi orari la indicano
(`meeting_slots.meeting_day_id`): così la regola «al più un colloquio per docente e per figlio»
vale solo per quei blocchi e non tocca i ricevimenti ordinari, dove due blocchi di fila con lo
stesso docente restano possibili. Quanti colloqui con lo stesso docente sono ammessi è una scelta
della scuola (`schools.meeting_day_blocks_per_teacher`, 1 all'inizio, `GET`/`POST
/school/meeting-settings`, presidenza). Solo la presidenza può pubblicare un pomeriggio con un
altro numero: la segreteria pubblica con quello della scuola (un numero diverso risponde 403
`role_required`), così la scelta della presidenza non dipende dall'ufficio. Il pomeriggio tiene il
numero con cui è nato, anche se la scuola cambia idea dopo. Il conteggio è per figlio, con
qualunque genitore o tutore, sulle prenotazioni valide (una disdetta libera il posto), sotto un
lock consultivo perché due prenotazioni insieme si contino una dopo l'altra. Il codice d'errore è
`one_per_teacher` (quello della scheda); `teacher_already_booked`, mai risposto dall'API, è
sparito dal dominio. Il pomeriggio non si annulla in blocco: si annullano i suoi orari.

Da verificare: il limite è contato per figlio; una scuola che volesse contarlo per famiglia
(fratelli con lo stesso docente) oggi non può, e sarebbe un'altra scelta della scuola. Il massimo
di 10 colloqui per docente in un pomeriggio è un tetto tecnico, non normativo.

## 2026-11-08 — Colloqui online e promemoria (MEE-3)

Il colloquio online è un orario con `meeting_slots.online_url`, solo https e senza credenziali
nell'indirizzo (vincolo nel database, `isMeetingLink` nel dominio, `MeetingLinkSchema` nei
contratti). Il collegamento lo vedono il docente e la famiglia che ha prenotato quell'orario: le
altre famiglie vedono solo che è online (`online: true`). Non è un campo libero «luogo» perché
un collegamento a tutti aprirebbe la stanza a chi non ha prenotato.

Il promemoria è una riga della coda delle notifiche con un'ora d'invio (`scheduled_for`), del tipo
`meeting` che c'era già, per chi ha prenotato (anche se è l'autore della prenotazione). Quando lo
decide la scuola: giorni prima e ora (`schools.meeting_reminder_days`, null = nessun promemoria,
e `meeting_reminder_time`; il registro suggerisce il giorno prima alle 18:00), con
`GET/POST /school/meeting-reminder-settings` cambiati dalla presidenza e la schermata in
Parametri della scuola. Va solo sui canali dove la persona riceve i colloqui «subito»: un
promemoria nel riepilogo della sera potrebbe arrivare dopo il colloquio. Chi prenota quando il
momento è già passato lo riceve subito; nessuno se il colloquio è già cominciato. Annullare la
prenotazione o l'orario segna il promemoria `skipped` (`booking_cancelled`): non si cancella. Una
prenotazione tiene il promemoria che aveva; il cambio della scuola vale per le prenotazioni dopo.
La pagina della famiglia non promette il promemoria: dice che il collegamento compare appena si
prenota e che il promemoria arriva «se la scuola lo prevede».

`registro_schools_with_pending_notifications()` resta com'è (0111): filtrare lì per
`scheduled_for <= now()` userebbe l'ora del database e non il `now` del worker (che i test
spostano in avanti); il worker filtra già le righe non ancora dovute.

Da verificare: le 18:00 del giorno prima come suggerimento; il promemoria solo sui canali
«subito» (con i default l'email, che va nel riepilogo, non lo riceve); nessun promemoria al
docente; una scuola che volesse limitare i siti di videochiamata ammessi (elenco di domini, un
parametro in più); nei colloqui generali nessun `onlineUrl` (ogni docente ha la sua stanza); il
trasporto (`OutgoingNotification`) non distingue il promemoria dalla notifica della prenotazione.

## 2026-11-08 — Ricalcolo delle proposte dello scrutinio (SCR-1)

Le proposte si calcolano all'apertura dello scrutinio; un voto messo o annullato dopo cambia
medie e proposte solo quando chi presiede il consiglio (coordinatore o presidenza) le ricalcola
con `POST /scrutinies/:id/recompute`, mai da solo: il tabellone non cambia sotto gli occhi del
consiglio. Le medie seguono sempre i voti; la proposta che un docente ha già scritto resta
com'è oppure è sostituita da quella calcolata: è una scelta della scuola
(`schools.scrutiny_recompute_keeps_edited`, `recomputeKeepsEdited` di
`/school/scrutiny-settings`, vero all'inizio), non fissata nel codice. «Scritta dal docente»
vuol dire `scrutiny_grades.updated_by` valorizzato; quando la scuola sostituisce, `updated_by` e
`updated_at` tornano vuoti e il valore di prima resta in `audit_log` (`scrutiny.recompute`, con
ogni cambio da/a). L'ora dell'ultimo ricalcolo è `scrutiny_grades.recomputed_at`, congelata con
il resto dalla chiusura. Lo scrutinio chiuso non si ricalcola (`scrutiny_closed`). Il ricalcolo
blocca le righe delle proposte (`SELECT … FOR UPDATE`): una proposta che il docente scrive nello
stesso momento aspetta il ricalcolo o viene letta da lui, mai sovrascritta da una lettura vecchia.

Da verificare: se il ricalcolo debba tenere le proposte già scritte dal docente (all'inizio sì,
come nella scheda; la scuola può scegliere di sostituirle); studenti iscritti o cattedre aggiunte
dopo l'apertura non entrano nel ricalcolo (servirebbe una scheda nuova); le medie contano tutti i
voti del periodo, di ogni tipo di verifica (come all'apertura).

## 2026-11-08 — Giudizi di religione e dell'attività alternativa (SCR-2)

Religione cattolica e attività alternativa hanno un giudizio, non un voto (DPR 122/2009, art. 2,
c. 4-5, e art. 4, c. 1): due colonne di `scrutiny_students` (`religion_kind`, `religion_judgement`),
congelate con lo scrutinio, fuori da `scrutiny_grades` e dalla media. Lo scrive il docente di
religione della classe per chi si avvale dell'IRC, il docente della cattedra sul gruppo
`religion_alternative` per i membri del gruppo, oppure la presidenza; per studio assistito, studio
individuale e uscita nessun giudizio (`religion_judgement_not_applicable`). Prima di guardare lo
studente si controlla che chi scrive abbia la classe: a un docente di un'altra classe l'errore non
dice chi è nello scrutinio né chi si avvale dell'IRC (dato di categoria particolare). **Cambio di
comportamento**: le cattedre sui gruppi `religion_alternative` non entrano più fra le materie a voto
dello scrutinio. Il tipo è la scelta dell'anno al momento della scrittura: se la scelta cambia a
scrutinio aperto, il giudizio dell'altro tipo non si mostra più e va riscritto.
La scala è un parametro della scuola (`schools.religion_judgement_scale`, `GET/POST
school/religion-judgement-settings`, vuoto = proposta del registro «insufficiente, sufficiente,
discreto, buono, distinto, ottimo»). I giudizi già scritti restano con le loro parole.
**Da verificare**: la scala di legge e quella in uso (DPR 122/2009, art. 2; C.M. sulla nota
separata), con il collegio docenti; e se basta mostrare nel tabellone ai docenti della classe chi si
avvale dell'IRC (dato di categoria particolare, GDPR art. 9) o se va limitato: da confermare con il DPO.

## 2026-11-08 — Il tabellone pubblicato alle famiglie (SCR-3)

Il presidente del consiglio (coordinatore o presidenza) pubblica il tabellone dello scrutinio
finale chiuso con `POST /scrutinies/:id/publish`: una volta, chi e quando in `scrutinies.published_at`
e `published_by`, mai ritirato né riscritto (trigger), riga in `audit_log`. Famiglie, studenti e
docenti della classe lo leggono con `GET /classes/:id/published-outcomes`: solo nome, cognome ed
esito (Garante privacy, «La scuola a prova di privacy»): mai voti, medie, crediti, carenze né il
motivo di una non ammissione; l'anno non valido per le assenze si legge «non ammesso». Dopo il
completamento di settembre il tabellone mostra l'esito deciso. Due scelte sono della scuola
(`GET/POST /school/tabellone-settings`, blocco in `/segreteria/parametri`): come compare il giudizio
sospeso prima di settembre (`shown` «sospensione del giudizio», senza materie, all'inizio; oppure
`pending` «esito in attesa») e per quanti giorni il tabellone resta visibile (all'inizio senza
limite). **Da verificare**: quale lettura del giudizio sospeso indica il Garante e se c'è un
periodo massimo di pubblicazione da proporre come valore iniziale.

## 2026-11-08 — Lo studente maggiorenne sceglie che cosa vedono i genitori (FAM-1)

Da maggiorenne lo studente decide, voce per voce, se i genitori vedono ancora il registro (voti,
assenze, note, documenti e colloqui) e se ricevono le comunicazioni della scuola. La scelta è un
atto: ogni scelta è una riga nuova di `adult_student_consents`, vale l'ultima, le precedenti
restano (mai modificate né cancellate). Sceglie solo lo studente con il suo accesso, mai un
genitore né la segreteria per lui. Finché non sceglie vale la regola della scuola
(`adult_guardian_access`). Passa tutto da `guardianMay` (`packages/domain/src/guardianship.ts`),
quindi da `guardianMayAct`/`guardedStudents`/`communicationGuardians`: ogni modulo la segue.
Giustificare resta una scelta della scuola (`adult_guardians_can_justify`), ma se lo studente
toglie il registro ai genitori toglie anche le giustificazioni (giustificare vuol dire vedere le
assenze). Le deleghe al ritiro restano solo per i minorenni. Una tutela esclusa dal giudice resta
esclusa, qualunque cosa scelga lo studente.

Scelta della scuola: `adult_students_choose` (sì all'inizio), in «Parametri» › «Studenti
maggiorenni». Se la scuola la spegne, vale di nuovo la sua regola per tutti; le scelte già fatte
restano registrate e tornano a valere se la riaccende.

**Da verificare**: GDPR art. 8 e l'età dalla quale lo studente decide sui suoi dati scolastici (qui
la maggiore età, 18 anni, c.c. art. 2); se una scuola possa davvero non far scegliere lo studente
maggiorenne (per ora è un parametro, con il sì all'inizio); se servano altre voci separate (per
esempio le assenze separate dai voti, o i colloqui separati dal registro).

## 2026-11-08 — Supplenze ibride: la scuola sceglie registro, foglio o tutti e due (SUB-7)

Ogni flusso con un foglio è ibrido carta/digitale e lo decide la scuola. Per le supplenze due
scelte, nel gruppo `SUBSTITUTION_SIGNATURES` (`schools.substitution_acknowledgement`,
`schools.substitution_lesson_signature`): dove si prende visione e dove si firma l'ora, `register`,
`paper` o `both`; all'inizio `both`, come funzionava il registro (vale l'una o l'altra). Il foglio
di carta resta e si parla con il registro: la segreteria o la presidenza segnano «firmato sul
foglio» (`substitution_paper_signatures`, chi e quando, in `audit_log`, si annulla con motivo e non
si cancella); il segno vale come presa visione e come firma dell'ora dove la scuola usa la carta.
Il foglio stampato scrive nella casella le firme già fatte nel registro, così sulla carta firma
solo chi non l'ha fatto; con il solo registro diventa l'elenco per la portineria senza colonna;
con la sola carta il registro non chiede al docente né la presa visione né la firma (ma non la
rifiuta: la lezione resta un atto del registro di classe). Che cosa è successo non si nasconde:
una presa visione nel registro resta «nel registro» anche se poi la scuola sceglie la carta. La
regola sta in `substitutionProgress` del dominio e l'API manda `progress` già calcolato. La
scansione del foglio firmato è facoltativa e si allega al giorno (`substitution_sheets`, allegati
`substitution_sheet`, per segreteria e presidenza). Una supplenza segnata firmata sul foglio non
si annulla, come una firmata nel registro: prima si toglie il segno.

La segreteria (`register.admin`) apre `/segreteria/supplenze` ma vede solo le supplenze del
giorno, il segno sul foglio, la scansione e le scelte in lettura: il cruscotto delle ore scoperte,
l'assegnazione e l'annullamento delle supplenze restano della presidenza. Se il foglio ha ancora
le firme lo dice l'API (`sheetSignatures` in `GET substitution-sheets?date=`, oltre che nel
cruscotto), così la web non ripete la regola.

**Da verificare**: se, con la firma dell'ora «solo sul foglio», il registro debba anche rifiutare
la firma della lezione del supplente (oggi non la chiede soltanto; sarebbe una terza voce del
gruppo); il valore iniziale `both` per entrambe le scelte; chi segna «firmato sul foglio» (oggi
`register.admin`: presidenza e segreteria).

## 2026-11-08 — Supplenze: annullamento avvisato, avviso dalle annotazioni, firma dell'anticipo (SUB-8)

- Quando si annulla l'**ultima** entrata posticipata (o uscita anticipata) del giorno di una classe e
  le famiglie erano state avvisate, ricevono un nuovo avviso con presa visione che dice che è annullata
  e la classe segue l'orario (`classChangeCancelledNotice`: classe e giorno, mai il docente né il
  motivo). Se ne restano altre, come in SUB-6, ricevono l'avviso con l'ora che vale, ora calcolata
  sull'orario della classe (`classChangeHour`). Vale anche per l'uscita di un anticipo annullato
  (l'avviso nuovo finisce nei dettagli di `substitution.cancel`). Segue la stessa scelta
  `notifyFamilies`: se la scuola non avvisa, nessun avviso. All'integrazione: se poi la classe ha di
  nuovo un'entrata (o uscita) quel giorno, l'avviso «annullata» si ritira con quello nuovo (trovato per
  classe e titolo), così alle famiglie resta un solo avviso valido.
- Un `late_entry`/`early_exit` scritto da `POST class-events` (elenco delle annotazioni) manda lo
  stesso avviso del cruscotto, con la stessa scelta della scuola; l'ora d'entrata o d'uscita è
  calcolata dalle ore indicate e dall'orario della classe.
- Chi anticipa firma, nell'ora anticipata, la **propria materia** nel proprio ruolo (valore iniziale
  `own_subject`): fa la sua lezione un'ora prima. Se la scuola preferisce, firma **come supplente**
  (`substitute`: ruolo `substitute` con la supplenza collegata, materia dell'assente o propria). È una
  scelta della scuola in `GET/POST school/cover-options-settings` (`anticipationSignature`, colonna
  `schools.cover_anticipation_signature`, testo: un valore sconosciuto vale `own_subject`); il campo è
  facoltativo nella richiesta così i client scritti prima non lo cancellano. Il cruscotto «Oggi» del
  docente propone l'ora con la materia giusta; `basis` resta `substitution`.

**Da verificare** con un DS: se in modalità `own_subject` chi anticipa debba poter firmare anche la
materia dell'assente (oggi no: motivo `anticipation_own_subject`; si cambia scegliendo `substitute`).
Restano all'umano: permessi firmati per un'uscita anticipata decisa la mattina, e se le presenze dei
singoli studenti debbano mostrare l'entrata o l'uscita della classe.

## 2026-11-08 — I desiderata li scrive il docente, con le regole della scuola (ORA-5)

Il docente scrive i propri desiderata (giorno libero fra alcuni giorni, ingresso da un'ora, uscita
entro un'ora) da `/personale/desiderata`, nella stessa riga di `teacher_timetable_terms` che la
segreteria già usava: il docente tocca solo i desiderata, le ore in cui non c'è e il massimo al
giorno restano della segreteria. Sono scelte della scuola, in `timetable_settings` con la settimana
del generatore e cambiate dalla presidenza nella stessa schermata: se li accoglie (c'era già),
l'ultimo giorno per scriverli (compreso, ora italiana; vuoto = nessuna scadenza), i tipi accolti
(predefiniti tutti e tre) e fra almeno quanti giorni si sceglie il giorno libero (predefinito 1,
come prima). Un tipo tolto dopo che i docenti lo hanno scritto non entra più nelle bozze nuove
(`prepareSolverInput` lo lascia fuori). Dopo la scadenza il docente non scrive più: la segreteria
può ancora correggere per lui. Quando la segreteria salva le condizioni di un docente, solo i
desiderata che aggiunge o cambia seguono le regole di oggi: quelli già scritti e rimandati uguali
non bloccano il salvataggio delle ore in cui non c'è o del massimo al giorno (all'integrazione).
L'esito si calcola sulla bozza (`wishOutcomes`, dominio): accolto o no, e il motivo: «non c'è
posto» quando le ore del docente non entrano nella settimana con quel desiderata (capienza contata
con le ore in cui non c'è e il massimo al giorno), altrimenti i giorni o le ore che le classi hanno
occupato; «generata senza i desiderata» se la scuola non li accoglieva quando la bozza è stata
chiesta. Il docente vede l'esito sull'ultima bozza pubblicata dell'anno; la presidenza vede in ogni
bozza quanti desiderata accoglie su quanti e l'esito per docente.

**Da verificare**: la scadenza è un giorno compreso, ora italiana (un'ora precisa vorrebbe una
colonna `timestamptz`); un desiderata per tipo, senza «al massimo due fra i tre» né priorità fra
desiderata; nessuna precedenza fra docenti (legge 104, figli piccoli, più scuole), da decidere con
l'umano; il motivo «le regole delle classi non hanno lasciato posto» elenca le ore fuori dal
desiderata, non prova che fosse impossibile.

## 2026-11-08 — Lezioni contemporanee fra classi nel generatore dell'orario (ORA-6)

Religione e attività alternativa, lingue a classi aperte e materie delle articolazioni stanno alla
stessa ora in tutte le classi del gruppo. Quali cattedre stanno insieme lo sceglie la scuola: una
tabella per anno, `timetable_parallel_sets` (nome e cattedre), che la presidenza o la segreteria
crea, cambia e archivia nel blocco «Lezioni contemporanee» del generatore. Senza gruppi il
comportamento è quello di prima. Le cattedre dello stesso gruppo di studio (`study_groups`) e della
stessa materia stanno insieme sempre, senza scelta: sono gli stessi studenti.

Nel motore un gruppo è un insieme di lezioni di classi diverse (`parallel` di `SolverInput`) con
le stesse ore settimanali: il riempimento iniziale le mette nelle ore che le classi hanno in comune,
e una mossa che tocca un'ora del gruppo scambia le stesse due ore in tutte le classi del gruppo (e
dei gruppi che incontra), quindi il gruppo si sposta intero. Ore del gruppo separate sono una regola
rigida (`parallel_apart`). Un docente in più lezioni del gruppo (un solo docente di alternativa per
due classi) conta una volta in ogni ora, anche nel controllo dei carichi prima di generare.
Le cattedre del gruppo nella stessa classe (religione e alternativa della 3ª A) diventano una
lezione sola con tutti i docenti e tutte le cattedre, come la compresenza: la pubblicazione scrive
una riga di `timetable_entries` per cattedra, la bozza mostra «Religione / Attività alternativa».
Lo scambio a mano (ORA-4) sposta il gruppo intero, o si rifiuta (`parallel_hour_missing`).

Una compresenza (`lab_codocent`) cerca la sua cattedra curricolare per classe, materia e gruppo di
studio (due lingue della stessa classe restano distinte); se non la trova e nella classe c'è una
sola cattedra curricolare di quella materia, prende quella, come prima di ORA-6: l'API non obbliga
la compresenza ad avere il gruppo di studio della sua cattedra.

Alternativa scartata: gruppi fatti di gruppi di studio interi. Un gruppo di articolazione ha più
materie con ore diverse e non tutte vanno alla stessa ora: si scelgono le cattedre.

Da verificare: se una scuola vuole poter spegnere la regola fissa «stesso gruppo di studio e stessa
materia = sempre insieme» (gruppi di studio «di comodo»); se l'ora di religione va messa in prima o
ultima ora per chi esce da scuola (sarebbe una preferenza del motore, non fatta).

## 2026-11-08 — Monte ore personale dello studente (TT-2)

Il monte ore personale è una riga di `student_annual_minutes` per studente e anno (minuti
dell'anno, motivo, atto che lo ha deciso, chi l'ha registrato), non colonne sull'iscrizione né ore
settimanali con date: l'atto (PEI, PDP, delibera del consiglio di classe) fissa di solito un monte
ore dell'anno, e la classe può cambiare durante l'anno senza che l'atto cambi. Vale l'ultima riga
non annullata dell'anno; un cambio è una riga nuova, un errore si annulla con il motivo. Lo
registra solo l'amministrazione (`register.admin`), mai oltre il monte ore della classe
(`above_class_minutes`); se il monte ore della classe poi scende sotto, il limite si calcola su
quello della classe (`effectiveAnnualMinutes`). Sullo stesso monte ore si calcolano anche la quota
delle assenze nelle statistiche della classe e nel rischio di dispersione. Quali motivi la scuola
ammette (orario ridotto, religione non svolta con uscita da scuola, esonero, altro atto) e se l'atto
è obbligatorio sono scelte della scuola (`schools.personal_minutes_*`, «Parametri della scuola»,
all'inizio tutti i motivi e atto obbligatorio). Gli esoneri che esistono (`exemptions`, pratica di
educazione fisica) non lo riducono: lo studente è presente.

Da verificare: quali motivi riducano il monte ore per legge (DPR 122/2009 art. 14 c. 7; la
religione non svolta con uscita da scuola dalla C.M. 20/2011, da confermare); un monte ore personale
per uno studente senza classe nell'anno è accettato senza confronto; le uscite fisse di ogni giorno
dell'orario ridotto vanno coperte dai permessi permanenti, non registrate come assenze; motivo e atto
possono rivelare dati di salute (PEI): l'elenco è solo dell'amministrazione, valutare se la sua
lettura vada in `audit_log`.

## 2026-11-08 — Rinuncia ai corsi di recupero: un atto per carenza, regole della scuola (REC-2)

La dichiarazione della famiglia di non avvalersi del corso di recupero organizzato dalla scuola
(O.M. 92/2007, art. 7) è un atto: `recovery_opt_outs`, una valida per carenza, con data, chi l'ha
presentata (`guardian`, `student` maggiorenne, `office` per una consegnata su carta) e
`declared_by`; si ritira annullandola con un motivo, chi l'ha presentata o la segreteria. La
presentano il genitore che può agire sulla carriera (stessa regola di `relationToStudent`, quindi
mai l'escluso dal giudice, il genitore del maggiorenne solo se la scuola glielo lascia vedere), la
segreteria per una su carta, lo studente maggiorenne se la scuola lo ammette; mai un docente. La
data non è futura e non precede la chiusura dello scrutinio. Il genitore e lo studente dichiarano
sempre con la data di oggi (`declared_on_not_allowed` per un'altra data) e il termine si conta su
quel giorno: solo la segreteria, che registra una dichiarazione consegnata su carta, mette una data
passata, che deve comunque stare nel termine. Così la famiglia non aggira il termine né scrive una
data falsa in un atto. Finché la dichiarazione vale, la carenza non si iscrive al corso
(`debt_opted_out`); lo studente sostiene comunque la prova. Parametri della scuola
(`GET`/`POST school/recovery-opt-out-settings`): `adultStudentDeclares` (sì all'inizio) e
`deadlineDays`, entro quanti giorni dalla chiusura dello scrutinio finale (nessun termine
all'inizio). Da verificare: la forma della dichiarazione richiesta dall'O.M. 92/2007, art. 7
(basta una dichiarazione nel registro con data e autore, o serve un modulo firmato e
protocollato?), se lo studente maggiorenne possa dichiarare da sé, se un termine sia d'uso o
previsto, e quale genitore dichiara (oggi chi vede la carriera, area `record`, non la regola più
stretta delle giustificazioni).

## 2026-11-08 — Graduatorie d'istituto e convocazioni dei supplenti (PERS-9)

La segreteria del personale (`staff.admin`) importa le graduatorie d'istituto da un file
(`graduatoria;fascia;posizione;cognome;nome;codice_fiscale;email`, `punteggio` facoltativo) con
anteprima, tutto o niente: una graduatoria del file sostituisce quella che la scuola aveva (le
righe vecchie si annullano, non si cancellano; le convocazioni passate restano). Apre un posto
(graduatoria, ruolo, tipo di supplenza, ore, dal–al, motivo, plesso, cattedra) e convoca i primi
aspiranti in ordine di fascia e posizione; il worker manda a ciascuno un'email con il posto e la
scadenza, mai il motivo (può nominare l'assente e la sua salute). Le risposte arrivano per email,
PEC o telefono e la segreteria le registra una volta; l'accettazione, nella stessa transazione,
crea o ritrova l'account (prima per codice fiscale, poi per email) con il ruolo dal primo
all'ultimo giorno del posto, l'invito a scegliere la password se non ne ha, la riga di
`staff_contracts`, la registrazione di protocollo in uscita riservata alla persona (VII.1, nel
fascicolo personale se aperto) e le cattedre (`teachings` dal–al). Scelte della scuola
(`GET`/`POST /school/hiring-settings`, presidenza): quanti aspiranti insieme (1), ore per rispondere (24), se
chi ha rinunciato non è riconvocato dalla stessa graduatoria nell'anno (sì), se si convoca anche
chi ha già un posto della scuola negli stessi giorni (no), che cosa dice l'email su come
rispondere. Un'accettazione dopo la scadenza è rifiutata; una rinuncia si registra anche dopo.
All'integrazione: chi torna per una nuova supplenza e ha già il ruolo con date scadute o più
corte ha la membership allargata al posto (inizio più antico, fine più lontana, `null` resta senza
limite; date di prima e dopo in `audit_log`); chi è già stato convocato per un posto non lo è di
nuovo dopo una nuova importazione (si confronta il codice fiscale, non la riga); il ritiro di una
convocazione prende il lucchetto del posto e il trigger `registro_hiring_answer_once` rifiuta il
ritiro di una convocazione accettata. Da verificare: il formato dei file del SIDI (oggi
`graduatoria;fascia;posizione;cognome;nome;codice_fiscale;email`); l'ordine fascia → posizione è
fisso come regola di legge, senza precedenze e riserve (L. 104/1992); gli effetti di legge della
rinuncia e se la mancata risposta valga rinuncia (oggi non esclude); i completamenti d'orario non
sono calcolati; l'accettazione dopo la scadenza è rifiutata (`deadline_passed`); se la segreteria
del personale possa creare account senza `register.admin` (`PeopleService.prepareHiredMember`).

## 2026-11-08 — Certificati e dichiarazioni del personale: documento informatico o carta, sceglie la scuola (PERS-11)

Dal fascicolo la segreteria del personale rilascia il certificato di servizio (periodi, qualifica,
rapporto, classe di concorso e, se la scuola vuole, ore settimanali e part time, presi dalla storia
dello stato giuridico) e le dichiarazioni dai modelli della scuola, con segnaposto riempiti dal
fascicolo. Ognuno è registrato a protocollo in uscita, riservato alla persona, entra nel fascicolo
personale e arriva alla persona con la notifica `staff_certificate` (solo l'id). Il personale lo
chiede dallo sportello con il tipo nuovo `certificate`, che non decide nessuno: lo evade la
segreteria rilasciando il documento, e la richiesta diventa accolta con il protocollo del
certificato.

Niente è fisso nel codice: il gruppo `STAFF_CERTIFICATES` (`schools.staff_certificate_policy`,
`GET/POST /school/staff-certificate-settings`, blocco in Parametri, lo cambia la presidenza)
sceglie la forma (`digital` all'inizio: il PDF è l'originale, salvato una volta nello storage con
la sua impronta SHA-256; `paper`: il PDF si stampa e si firma a mano, e si ristampa uguale da
`content`), se la segreteria può usare l'altra forma, chi firma (dirigente o DSGA), le parole al
posto della firma sul documento informatico, se riportare le ore, la classe del titolario
(`VII.2` all'inizio) e i modelli. Il registro non firma digitalmente: una scuola che firma con un
suo strumento lo dice nelle parole al posto della firma. La dicitura dell'art. 40, c. 02, DPR
445/2000 è di legge e sta nel dominio (`PRIVATE_USE_NOTICE`).

Ogni certificato tiene ciò che ha stampato (`content`): una variazione successiva dello stato
giuridico non lo cambia. Il testo di una dichiarazione resta fuori da `audit_log` (tipo, forma,
protocollo, impronta sì). L'impronta resta su `staff_certificates`, non su
`protocol_entries.document_sha256`: il PDF riporta il numero di protocollo, che si conosce solo
dopo la registrazione, e la riga di protocollo non si aggiorna.

All'integrazione: anche il dirigente chiede un certificato dallo sportello (il tipo `certificate`
non passa da chi decide; `decider_role` resta `principal` come segnaposto, che `decide` non legge
perché rifiuta con `issued_by_office`); il certificato di servizio dice «presta servizio» solo se
l'ultimo periodo non è finito il giorno del rilascio, altrimenti «ha prestato servizio»; il vincolo
`staff_requests_absence_check` ammette una richiesta `certificate` accolta senza assenza
(migrazione 0208).

Da verificare: le parole al posto della firma sul documento informatico (il default cita l'art. 3,
c. 2, D.Lgs. 39/1993; per un documento informatico della PA il CAD, artt. 20 e 23-ter, può volere
la firma digitale o un sigillo elettronico qualificato); se la dicitura dell'art. 40 DPR 445/2000
va anche sulle dichiarazioni (oggi su tutti e due); la classe `VII.2` anche per la richiesta in
entrata invece di `VII.4`; l'imposta di bollo, che il registro non gestisce; il rilascio chiede
solo `staff.admin`, non `protocol.register`.

## 2026-11-08 — Decreti di assenza e conteggi per tipo di contratto (PERS-12)

- **Le regole sono della scuola**, con la lettura del CCNL come proposta
  (`packages/domain/src/staff-absences.ts`, `DEFAULT_STAFF_ABSENCE_RULES`; colonna jsonb
  `schools.staff_absence_rules`, `NULL` = proposta; `/school/staff-absence-settings`, scrive la
  presidenza): per tre gruppi di rapporto (tempo indeterminato; determinato annuale o fino al 30
  giugno; supplenza breve) il periodo in mesi, i giorni di conservazione del posto e le fasce di
  retribuzione (fino a sei; la schermata mostra sempre una colonna vuota in più, così salvarla non
  perde mai una fascia); i primi giorni di ogni malattia con la trattenuta (D.L. 112/2008, art. 71:
  10); i tipi non retribuiti (sciopero), quelli che riducono le ferie e quelli non utili per
  l'anzianità (nessuno, finché la scuola non sceglie); se i giorni di malattia senza retribuzione
  riducono ferie e anzianità (sì); se il decreto si emette con l'accoglimento (no); i «VISTO…».
- **Giorni di calendario**: comporto, trattenute e riduzioni contano i giorni di calendario, festivi
  compresi; il periodo di comporto è quello che precede ogni giorno di malattia (36 mesi). Un
  rapporto non registrato si legge come tempo indeterminato (il più tutelato).
- **Ferie perse in proporzione**: ferie dell'anno × giorni che le riducono / giorni dell'anno
  scolastico, arrotondato; tolte sia dal saldo sia dal controllo delle domande nuove di ferie.
- **Il decreto è un atto a sé**: PDF (pdf-lib) salvato nello storage (`<scuola>/<dcr_…>`), una
  registrazione di protocollo in uscita riservata al richiedente con lo SHA-256 del PDF
  (`document_sha256`), nel fascicolo personale; uno per domanda (`staff_decrees`, mai modificato).
  L'oggetto del protocollo non dice il tipo («Decreto di assenza relativo alla prot. n. …»); il PDF
  sì, perché è riservato. Lo emette chi segue il personale (`staff.admin`); lo legge il richiedente.
- **Conteggi solo sulle assenze avvenute**: domande accolte e comunicazioni registrate, non quelle
  in attesa. All'integrazione: una richiesta `certificate` evasa (PERS-11) non è un'assenza, quindi
  non conta, non è tra i decreti da emettere e il decreto si rifiuta con `not_an_absence`.

Da verificare con un DSGA: comporto e fasce (tempo indeterminato 540 giorni in 36 mesi, 270 al
100%, 90 al 90%, 180 al 50%, CCNL 2006-09 art. 17; determinato 270 giorni, 30 al 100% e 60 al 50%,
art. 19 c. 3; supplenza breve 30 giorni al 50%, art. 19 c. 10, qui in 12 mesi anziché nell'anno
scolastico); le eccezioni alla trattenuta del D.L. 112/2008 (ricovero, day hospital, gravi
patologie, infortunio) non sono distinte; se domande consecutive di malattia sono lo stesso evento;
quali tipi riducono ferie e anzianità (il tipo `leave` mescola congedi retribuiti e non: forse un
tipo `unpaid_leave`); i riferimenti normativi per tipo (`STAFF_DECREE_KIND_RULES`) al CCNL in
vigore.

## 2026-11-08 — Ore eccedenti: il registro le somma dagli atti, con la regola della scuola (PERS-14)

Le ore eccedenti e le attività aggiuntive non si ribattono: `GET staff-extra-hours` le somma per
docente e mese dagli atti che il registro ha già. Una supplenza conta se il supplente l'ha firmata
(firma e lezione non annullate), se non è annullata, se non ha recuperato minuti della banca delle
ore (una voce `recovered` in vigore) e se non è un'anticipazione (il docente fa prima una sua ora,
non un'ora in più). Gli incontri dei corsi contano se il corso e l'incontro non sono annullati e se
il tipo di corso è tra quelli scelti dalla scuola. Cosa conta è una scelta della scuola
(`schools.extra_hours_support_kinds`, all'inizio corsi di recupero e sportelli, e
`schools.extra_hours_substitution_unit`, all'inizio un'ora per supplenza; in alternativa i minuti
della lezione firmata), cambiata dalla presidenza in «Ore eccedenti». Il riepilogo si calcola a
ogni lettura: una regola cambiata vale anche per i mesi passati, e la risposta dice con quale regola
è stato contato. Niente tabella nuova: la liquidazione resta nei rendiconti delle nomine (COMP-3/4).

- **Da verificare** con un DS o il DSGA: le ore eccedenti di supplenza si pagano a unità oraria
  (un'ora per supplenza, scelta iniziale) o a minuti quando l'ora è ridotta (50 minuti)?
- **Da verificare**: se i corsi di potenziamento si pagano a ore come attività aggiuntive o con
  la loro nomina; all'inizio non contano.
- Una supplenza che ha recuperato solo una parte dei minuti dovuti oggi non conta per niente; le
  anticipazioni (SUB-6) non contano mai. Contarle sarebbe una scelta in più della scuola.

## 2026-11-08 — Il rendiconto proposto dal registro: fonti per voce, arrotondamento della scuola (COMP-4)

Come collegare una nomina alle attività che il registro conosce: **per voce della contrattazione**,
non per nomina né per classe. Ogni voce (`compensation_lines.report_sources`) dice che cosa del
registro paga: incontri dei corsi di recupero, degli sportelli, dei corsi di potenziamento, attività
PCTO registrate da tutor, ore eccedenti di supplenza; vuoto all'inizio, lo sceglie la scuola
(DSGA e DS, «Ore dal registro» nel MOF) come ha deciso la contrattazione. La proposta conta ciò che
la persona nominata ha fatto dall'inizio della nomina alla fine (o a oggi) e diventa ore intere con
l'arrotondamento che la scuola sceglie (`schools.report_hour_rounding`: per difetto all'inizio, mai
un'ora non svolta; all'ora più vicina; per eccesso). Regole nel dominio
(`packages/domain/src/report-suggestions.ts`), nessuna nella web. Un'ora di supplenza è eccedente
se non è fra le ore a disposizione del docente in quel giorno e non restituisce ore della banca;
conta un'ora intera. Un'attività PCTO registrata per più studenti conta una volta, con le ore più
lunghe. È solo una proposta: la persona la corregge, il DS verifica come prima. Migrazioni
0213-0214 (due colonne, due grant di UPDATE per colonna; nessuna tabella nuova, RLS invariata).

- **Da verificare** con un DS e un DSGA: quali attività si pagano davvero a ore dal fondo e da
  quale voce. Il registro non decide nulla: ogni voce parte senza fonti.
- **Ore del tutor PCTO**: il registro conosce le ore dell'attività dello studente, non quelle del
  tutor. Oggi la proposta usa le ore dell'attività (una volta per attività e date, le più lunghe);
  potrebbe servire un parametro (ore fisse per studente seguito, o niente ore e solo le date).
- **Ore eccedenti**: un'ora liberata dalla classe del docente fuori (uscita, gita) non si riconosce
  a posteriori e risulta eccedente; il docente corregge. Ogni supplenza conta 60 minuti, anche con
  unità orarie più brevi: se la scuola paga i minuti effettivi va aggiunto un parametro.
- **Sovrapposizioni**: due nomine dello stesso docente su voci con la stessa fonte propongono le
  stesse date due volte. Se capita, servirà un legame più stretto (un corso preciso sulla nomina).
- Il CHECK su `report_sources` elenca i valori: aggiungendone uno, la migrazione sostituisce il
  vincolo (i valori si aggiungono in fondo a `REPORT_SOURCES`, mai rinominati).

### 2026-11-08 — Organigramma pubblico: lo decide la scuola, spento all'inizio (ORG-2)

La versione pubblica dell'organigramma esce in Amministrazione trasparente (D.Lgs. 33/2013,
art. 13, «Organizzazione › Articolazione degli uffici») dentro la risposta di
`GET public/schools/:codice/transparency` (`organigram`), senza accesso. Escono solo nome, tipo e
titolo dell'incarico, classe e plesso: mai id, recapiti o date (minimizzazione, GDPR art. 5).
Cosa pubblicare è una scelta della scuola (`schools.public_organigram*`, gruppo
`PUBLIC_ORGANIGRAM`, `GET`/`POST school/public-organigram-settings`, blocco «Organigramma
pubblico» in `/organigramma`): se pubblicarlo (spento all'inizio, come prima del 8/11), se con
dirigente, vicario e DSGA (sì), quali tipi di incarico (collaboratori, responsabili di plesso,
funzioni strumentali, referenti, animatore digitale, sicurezza; i tutor delle classi e «altro»
restano interni) e in quale sezione («organizzazione/articolazione-uffici»). Se la sezione non è
tra quelle della scuola, la pagina mostra l'organigramma in un blocco a sé. L'anno è quello in
corso (o l'ultimo cominciato), con gli incarichi in vigore oggi, come per il personale.

Da verificare:
- **Sezione giusta**: «Organizzazione › Articolazione degli uffici» (D.Lgs. 33/2013, art. 13 e
  allegato della delibera ANAC 430/2016 per le scuole). Il percorso è un parametro della scuola.
- **Tipi pubblicati all'inizio**: proposta del registro. Le figure della sicurezza e i referenti
  sono spesso pubblicati dalle scuole, ma ogni scuola può toglierli. I tutor PCTO e di stage
  restano interni (legano una persona a una classe di studenti).
- **Dirigenza**: si pubblica dai ruoli (`principal`, `vice_principal`, `dsga`); i recapiti
  istituzionali (art. 13, c. 1, lett. d) restano un contenuto a mano della sezione «Telefono e
  posta elettronica», non escono dall'organigramma.

### 2026-11-08 — Formato dei libri e tetto ridotto: scelte della scuola (TXT-1)

Ogni adozione ha il formato del DM 781/2013: cartaceo con contenuti digitali (tipo a, il valore
di partenza e quello delle adozioni già registrate), misto (tipo b), solo digitale (tipo c). Il
tetto della classe si abbassa della riduzione «misto» quando tutti i libri obbligatori sono misti
o digitali, della riduzione «digitale» quando sono tutti solo digitali; basta un cartaceo per
tenere il tetto pieno. Le due riduzioni (10% e 30% all'inizio) sono parametri della scuola
(`schools.textbook_mixed_reduction_percent`, `textbook_digital_reduction_percent`, nel gruppo
`TEXTBOOK_CAPS`), perché la norma va verificata anno per anno. Lo sforamento oltre il tetto è
coperto solo da una delibera motivata del collegio registrata per anno di corso e indirizzo (o per
tutto l'anno di corso), e solo entro la tolleranza della scuola: oltre, il prospetto dice «oltre
lo sforamento ammesso» qualunque cosa deliberi il collegio. La delibera motivata è un atto: si
annulla con motivo, non si riscrive. Il prospetto si scarica in CSV e si allega al verbale.

Da verificare:
- **Riduzioni per formato** (DM 781/2013, art. 3 e allegato; note successive sui tetti): se valgono
  ancora per l'anno in corso il 10% con tutti i testi in versione mista e il 30% con tutti in
  versione digitale. Sono parametri della scuola, correggibili senza codice.
- **Classe con libri misti e solo digitali insieme**: il registro applica la riduzione «misto» (la
  più prudente per le famiglie); verificare se la norma la prevede così.

### 2026-11-08 — I libri dello studente: collegamento digitale e codici di attivazione (TXT-2)

Studente e famiglia vedono i libri adottati della classe in `GET students/:id/textbooks`, con il
totale degli obbligatori e quello dei consigliati, il formato e il collegamento alla versione
digitale o alla piattaforma dell'editore. Il collegamento (`textbook_adoptions.digital_url`, solo
`https://`) è l'unica colonna dell'adozione che cambia dopo la delibera: non fa parte di ciò che il
collegio ha deciso (la guardia `registro_guard_adoption_decision` lo lascia passare); lo mettono chi
ha proposto il libro, i docenti della materia o la segreteria, e ogni modifica va in `audit_log`. Il
codice di attivazione (`textbook_activation_codes`) non è un atto: lo salvano, cambiano e tolgono lo
studente o la famiglia, lo vedono solo loro (mai il personale come tale), e `audit_log` registra
l'azione senza il codice. «Famiglia» si decide da sé, non dall'ordine di `relationToStudent`: un
docente o un membro della segreteria che è anche genitore dello studente, entrato con SPID o CIE,
salva e vede i codici del figlio. Se mostrare anche i libri consigliati e se tenere i codici nel
registro sono scelte della scuola (`/school/textbook-list-settings`, entrambe vere all'inizio, come
prima); i docenti vedono sempre l'elenco intero della classe. Con i codici spenti nessuno ne salva
di nuovi, ma i codici già salvati restano nel database finché chi li ha salvati non li toglie
(`{ code: null }` è sempre ammesso): spegnere l'opzione non cancella dati della famiglia senza che
lo sappia.

Da verificare:
- **Chi decide** se mostrare i consigliati e se tenere i codici: collegio o consiglio d'istituto;
  oggi la presidenza in Parametri › «Libri di testo per studenti e famiglie».
- **Privacy dei codici**: conservati in chiaro come il resto dei dati dello studente; se il DPO
  chiede cifratura a riposo, cancellazione quando la scuola spegne i codici o un tempo di
  conservazione (fine dell'anno scolastico), è un lavoro a parte.

### 2026-11-08 — Comodato d'uso dei libri: criteri della scuola, non del registro (TXT-3)

Il registro tiene le copie che la scuola presta (ISBN, inventario, stato), le domande delle
famiglie, le consegne e le restituzioni con lo stato della copia, i contributi e i buoni libri per
studente. La graduatoria non ha un ordine fisso: `rankLoanRequests` riceve i criteri deliberati
dalla scuola nel loro ordine (`schools.textbook_loan_criteria`, tra ISEE più basso, più figli a
carico, prima classe, ordine di arrivo) e la soglia ISEE facoltativa
(`schools.textbook_loan_isee_max_cents`); con la soglia, la domanda senza ISEE resta fuori
graduatoria o va in fondo come sceglie la scuola (`schools.textbook_loan_missing_isee`, `exclude`
all'inizio, oppure `last`). A parità su tutti i criteri della scuola il posto è condiviso, perché
nessun criterio della scuola li separa. Il giorno di restituzione è della scuola
(`schools.textbook_loan_return_by`, 30 giugno all'inizio). La presidenza li cambia da «Libri in
comodato». La domanda la presenta la famiglia, lo studente maggiorenne o la segreteria: lo studente
minorenne non dichiara l'ISEE della famiglia e non lo legge (come per i pagamenti). L'ISEE resta
nella domanda: non va nel registro delle azioni e non lo leggono i docenti. Una consegna collegata a
una domanda vuole una domanda accolta dello stesso studente e dello stesso anno. La copia cambia solo
lo stato, scritto a ogni restituzione; il prestito conserva lo stato in uscita e al rientro. Nulla si
cancella: copie fuori inventario, domande ritirate, consegne e contributi registrati per errore si
annullano con motivo.

Da verificare:
- **Criteri della graduatoria**: la normativa (L. 448/1998 art. 27, contributi regionali e
  comunali) lascia i criteri ai bandi e alle delibere del consiglio d'istituto. Verificare con una
  scuola vera se servono altri criteri (fratelli nella stessa scuola, disabilità) da aggiungere a
  `TEXTBOOK_LOAN_CRITERIA` (solo aggiunte).
- **Stati della copia** (`new`, `good`, `worn`, `damaged`, `lost`) sono un vocabolario fisso; una
  copia `damaged` o `lost` non si presta. Se una scuola vuole prestare anche copie danneggiate, è
  una scelta da rendere parametro.
- **Anno della domanda della famiglia**: senza `schoolYearId` l'API usa l'ultimo anno della scuola
  (le famiglie non leggono `GET school-years`). Se la scuola apre le domande per l'anno successivo
  prima di crearlo, la domanda va all'anno in corso.
- **«Prima classe»**: è l'anno di corso della classe in cui lo studente è iscritto nell'anno della
  domanda; senza iscrizione in quell'anno il criterio non lo favorisce.
- **Risarcimento** di una copia persa o danneggiata: non c'è; si potrebbe collegare ai pagamenti
  pagoPA. Scheda nuova da aprire.

### 2026-11-08 — Libri adottati sulla pagina pubblica e CSV delle adozioni (TXT-4)

Gli elenchi dei libri approvati dal collegio, per classe (anno di corso, sezione, indirizzo),
sono pubblici in `GET /public/schools/:codice/textbooks` e in `/scuole/[codice]/libri`, letti
come l'albo: la scuola trovata con `registro_public_school`, tutto sotto le sue policy, e solo i
campi del libro (mai chi l'ha proposto o deciso, mai il riferimento della delibera). Le proposte
non approvate, le respinte e le ritirate non escono mai. Il raggruppamento è per le chiavi
dell'adozione, non per le classi dell'anno: i libri dell'anno prossimo si pubblicano anche prima
che le classi esistano.
Il CSV delle adozioni (`GET textbook-adoptions/export`, il personale) ha una riga per libro e
classe: codice meccanografico, anno di corso, sezione, codice e nome dell'indirizzo, materia,
ISBN, autori, titolo, editore, prezzo con la virgola, «Sì»/«No» per nuova adozione, da acquistare
(= obbligatorio) e consigliato. Niente scelta fissa: la scuola decide se pubblicare, se mostrare
prezzi e consigliati e il separatore (`semicolon`, `comma`, `tab`), in Parametri
(`/school/textbook-publication-settings`); all'inizio tutto pubblico con il punto e virgola.
`toCsv` accetta ora il separatore (`;` resta il valore di sempre). Migrazioni 0223-0224.

Da verificare:
- **Tracciato della comunicazione delle adozioni**: le colonne seguono i campi che le scuole
  comunicano di solito (AIE), ma il tracciato esatto (ordine, nomi, codici, «volume», «in
  possesso») non è verificato. Se serve, diventa un altro parametro della scuola (ordine delle
  colonne) o un secondo formato.
- **«Da acquistare»**: oggi coincide con «obbligatorio». Un libro già in possesso degli studenti
  dagli anni precedenti andrebbe «No»: manca il dato nell'adozione (una colonna futura su
  `textbook_adoptions`).
- **Pubblicazione attiva all'inizio**: le adozioni deliberate sono atti pubblici e la nota annuale
  del Ministero chiede di pubblicarle sul sito della scuola; da confermare. La scuola può
  spegnerla in Parametri.

## 2026-11-08 — Notifiche push con Web Push scritto da noi, testo scelto dalla scuola (NOT-3)

**Decisione.** Il worker manda il canale push con Web Push (`apps/api/src/worker/web-push.ts`)
scritto sulla crittografia di Node, senza dipendenze nuove come per l'SMTP: payload cifrato per il
browser (RFC 8291, `aes128gcm`, provato byte per byte con l'esempio dell'RFC) e server identificato
con VAPID (RFC 8292, JWT ES256 di 12 ore). Chiavi in `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT` (tutte o nessuna, controllate all'avvio; `pnpm --filter @registro/api vapid-keys`
le genera); senza chiavi il push resta al log. I browser stanno in `push_subscriptions` (0225/0226),
salvati da `POST /me/push-subscriptions`: una riga viva per endpoint e scuola, così un browser
passato a un'altra persona smette di ricevere le notifiche della prima (`replaced`); il servizio
che risponde 404/410 chiude la riga (`expired`); mai cancellate. Il check sulla chiusura vuole
anche `revoked_reason is not null`: senza, una chiusura senza motivo passava (`null in (…)` è
`null`, e un check `null` non blocca). Il worker scrive solo ai servizi push dei browser
(`PUSH_SERVICE_HOSTS`, default Google, Mozilla, Apple, Microsoft), https sulla 443, senza seguire
redirect: una sottoscrizione la manda chi ha fatto l'accesso, e il worker non deve diventare un
modo per chiamare indirizzi interni. Chi non ha un browser attivo: la notifica push è `skipped`
(`no_push_subscription`), non `failed`. L'invito non va mai in push (il collegamento resta
nell'email). Il messaggio dice al più il tipo di novità, mai l'atto; che cosa dice lo sceglie la
scuola (`schools.push_detail`, `GET/POST school/push-settings`): `kind` («Un nuovo voto sul
registro», default, come l'oggetto dell'email) o `generic` («C'è una novità per te sul
registro»). Le frasi per tipo stanno in `NOTIFICATION_HEADLINES` del dominio, comuni a email e
push. La supplenza parte con urgenza alta; TTL di un giorno. Il service worker
(`apps/web/public/sw.js`) mostra solo la notifica, senza cache. Chiude NOT-3.

**Da verificare.** Se il default debba essere `generic` per i telefoni condivisi in famiglia; se
serve un'informativa specifica: l'endpoint passa per i server del fornitore del browser (Google,
Apple, Mozilla, Microsoft, anche fuori dall'UE) che vedono solo che arriva un messaggio cifrato;
l'elenco dei servizi push (`DEFAULT_PUSH_SERVICE_HOSTS`) è scritto a memoria e va confermato con i
browser reali; nessuna prova su Chrome, Firefox o iPhone (iOS 16.4+, con il registro sulla Home).

### 2026-11-08 — Prenotazioni settimanali, approvazione e orario delle aule (RES-1)

Una prenotazione «ogni settimana fino al» è una riga per settimana con lo stesso `series_id`,
inserite in un'unica istruzione: se una settimana è occupata il vincolo di esclusione rifiuta
tutto (409 `overlaps`), niente prenotazioni a metà. La settimana segue l'orologio italiano: col
cambio dell'ora legale l'ora resta la stessa. Una risorsa può chiedere l'approvazione
(`resources.needs_approval`): le sue prenotazioni nascono `pending` e tengono già l'orario
(primo arrivato), finché chi approva le approva o le rifiuta; il rifiuto è un annullamento con
il motivo, così l'atto resta. L'orario dice in quale aula si fa un'ora
(`timetable_entries.resource_id`): in quell'ora la risorsa non si prenota (409
`resource_in_timetable`), e l'ora della lezione si legge con le campanelle del plesso della
classe, non di quello dell'aula (come nel resto del registro); due classi diverse nella stessa
aula alla stessa ora sono rifiutate (422 `resource_double_booked`), la compresenza della stessa
classe no. Nulla è fisso: la durata massima, le settimane massime, se l'orario blocca, se un'ora
senza campanella occupa tutto il giorno e chi approva (segreteria o solo presidenza) sono scelte
della scuola (`schools.booking_*`, `GET/POST school/booking-settings`), con i valori di prima come
punto di partenza. Senza orario delle campanelle si preferisce rifiutare che sovrapporre: la
lezione occupa la giornata, finché la scuola non inserisce le ore o non sceglie diversamente.
Un'approvazione è un atto: un trigger (`registro_guard_booking_approval`) impedisce che una
prenotazione approvata torni in attesa o che l'approvazione si riscriva.
**Da verificare**: se per legge o regolamento in alcuni casi debba approvare la presidenza (per
esempio l'aula magna per le assemblee); ora è una scelta della scuola, con la segreteria
all'inizio.

## 2026-11-08 — Votazione segreta delle delibere (DEL-1)

Una delibera si vota in modo palese (default) o a scrutinio segreto (`voting` su `deliberations`).
Nel segreto si registrano solo i totali: favorevoli, contrari, astenuti, schede bianche e nulle,
tutti insieme non più dei presenti. Il voto di nessuno è noto, quindi il voto del presidente non
prevale (`chair_vote_not_allowed`): in parità la proposta è respinta, qualunque sia la regola della
scuola sulla parità, che vale solo per il voto palese (D.Lgs. 297/1994, art. 37, c. 3). Le schede
nulle non contano mai; le schede bianche per default non contano tra i voti validamente espressi
(come gli astenuti), ma la scuola può scegliere che contino (`schools.blank_ballots_rule`,
`deliberation-settings`), perché i regolamenti degli organi lo decidono in modi diversi. Il
controllo `deliberations_outcome_check` nel segreto vuole solo che un'approvazione abbia più
favorevoli che contrari: con le schede bianche contate una respinta con più favorevoli è coerente.
Un voto palese con schede bianche o nulle è rifiutato (`ballots_not_allowed`). Chi scrive il
verbale sceglie il tipo di votazione; il registro non decide quando il voto deve essere segreto.
L'atto pubblicato all'albo dice «A scrutinio segreto» con schede bianche e nulle
(`deliberationVotesLine`, la stessa forma della riga del verbale), così i totali tornano con i
votanti.

Da verificare: quando il voto deve essere segreto (votazioni che riguardano persone: comitato di
valutazione, tutor, commissioni) secondo il D.Lgs. 297/1994 e i regolamenti degli organi; se le
schede bianche contino tra i voti validamente espressi nella prassi prevalente; se serva impedire
il voto segreto per certi tipi di organo (oggi è ammesso per tutti).

## 2026-11-08 — Presenze per punto all'ordine del giorno (DEL-2)

Chi esce durante una seduta o arriva in ritardo si segna sulla sua presenza con il punto prima del
quale esce (`left_before_agenda_item_id`) o al quale entra (`arrived_at_agenda_item_id`), due
colonne di `meeting_attendance` invece di una tabella di movimenti: una persona entra al più una
volta e esce al più una volta, e la presenza resta una riga per convocato. La delibera calcola il
numero legale e il tetto dei votanti con i presenti al suo punto (`presentCountAtItem` nel
dominio); `presentCount` della delibera resta il dato fissato al voto. La bozza del verbale scrive
«X esce prima del punto N» ed «entra al punto N» all'inizio del punto. Non è una scelta della
scuola: il numero legale si verifica al momento del voto (quorum strutturale), quindi nessun
parametro.

Da verificare: chi entra ed esce più volte (esce al punto 2, rientra al 4) non è rappresentato,
servirebbe una tabella di movimenti; se un regolamento d'istituto contasse la presenza all'appello
iniziale per tutta la seduta (art. 37 d.lgs. 297/1994 e regolamenti), diventerebbe un gruppo di
`criteria.ts`.

### 2026-11-08 — Registro giornaliero di protocollo in conservazione (PROT-1)

**Contesto.** Il registro giornaliero di protocollo va trasmesso al sistema di conservazione entro
la giornata lavorativa successiva (DPCM 3 dicembre 2013, art. 7, c. 5). Il conservatore cambia da
scuola a scuola (accreditato, del ministero, di una rete) e molte scuole oggi lo versano a mano sul
portale del conservatore.

**Decisione.** Un invio per scuola e giorno (`protocol_preservations`, unico su `school_id, date`)
con l'impronta del CSV inviato, il canale e l'esito (`pending`, `sent`, `failed`). Il registro parla
con il conservatore attraverso `PreservationGateway` (`apps/api/src/protocol/preservation-gateway.ts`), come
pagoPA e la PEC: c'è solo il driver finto (`PRESERVATION_DRIVER=fake`, pacchetti `FAKE-…`, rifiuto
simulato con `simulateRefusal`), rifiutato in produzione, dove il valore predefinito è `none`. La
chiamata al conservatore avviene fuori dalla transazione: prima la riga `pending`, poi l'esito; il
driver vero deve usare l'id dell'invio come chiave di idempotenza. Un invio rifiutato si rimanda
sulla stessa riga (`retry`), un invio riuscito non cambia più; ogni passo è in `audit_log`.
Ibrido carta/digitale: con `packageId` la segreteria registra un versamento fatto a mano sul
portale del conservatore (anche quando il servizio non risponde). Le scelte sono della scuola
(`GET/POST /school/preservation-settings`, presidenza e DSGA): `mode` (`service` dal registro, `manual` a
mano; all'inizio `service`), `sendsEmptyDays` (all'inizio sì), `deadlineWorkingDays` (all'inizio
1) e `workingSaturday` (all'inizio no). I giorni lavorativi della scadenza saltano domeniche,
festività nazionali, il sabato se la segreteria non lavora e le chiusure di tutta la scuola del
calendario di tipo `local_holiday` (il santo patrono) e `school_closure` (le vacanze no: la
segreteria lavora). Al conservatore il servizio manda il registro intero, anche il contenuto delle
registrazioni riservate.

**Dopo la revisione (integrazione).** Un invio `sent` non cambia più: l'aggiornamento dell'esito ha
la condizione `status <> 'sent'` e un trigger della migrazione 0234 rifiuta qualsiasi modifica di
una riga `sent`; una risposta del conservatore arrivata dopo resta solo in `audit_log`
(`protocol.preservation_late_outcome`). `retry` blocca la riga (`FOR UPDATE`), la rimette
`pending` prima di chiamare il conservatore e rifiuta con 409 `delivery_in_progress` un invio
`pending` di meno di 5 minuti (limite tecnico, non della scuola). Il versamento a mano porta
`sha256`, l'impronta del file versato (calcolata nel browser, il file non lascia il computer): deve
essere il registro intero o quello che legge chi registra, con le riservate oscurate
(`sha256_mismatch`), e si conserva quella, così l'impronta corrisponde al file che ha davvero il
conservatore.

**Alternative scartate.** Chiamare il conservatore dentro la transazione (un commit fallito dopo
un'accettazione lascerebbe un pacchetto senza traccia); una riga per tentativo (i tentativi sono
in `audit_log`, la tabella resta una riga per giorno, quella che si legge).

**Da verificare.** Se al conservatore vada il registro intero o quello con le riservate oscurate
(DPO e manuale di conservazione); il formato del pacchetto con i metadati AgID (driver vero); chi
cambia i parametri (presidenza e chi ha `protocol.cancel`); se le chiusure di plesso fermino anche la
segreteria (oggi contano solo quelle di tutta la scuola).

### 2026-11-08 — Registro di protocollo di emergenza (PROT-5)

**Decisione.** Quando il protocollo informatico non si può usare (DPR 445/2000, art. 63), chi
risponde del servizio apre un registro di emergenza (`POST /protocol/emergency-registers`) con la
causa e la data e l'ora d'inizio dell'interruzione: l'apertura è l'autorizzazione e resta in
`audit_log`. Uno solo aperto alla volta per scuola. La segreteria registra i documenti con un
numero di emergenza proprio e la data e l'ora scritte nel registro, tra l'inizio dell'interruzione
e adesso; le registrazioni non si modificano. Alla chiusura, con la data e l'ora di fine (adesso,
se non si indicano), ogni registrazione riceve nell'ordine il numero successivo del protocollo
ordinario, nella stessa transazione e sotto il lock dell'anno, e il protocollo ordinario conserva
il collegamento (`protocol_entries.emergency_entry_id`, `emergencySignature` in lettura): art. 63,
c. 5. La data della registrazione ordinaria è quella del riporto; quella di emergenza resta nel
registro di emergenza. Una classe del titolario ritirata nel frattempo non impedisce il riporto.

Scelte della scuola (`POST school/emergency-protocol-settings`, le scrive il dirigente): il prefisso dei
numeri (`E` all'inizio), la numerazione (`year`: una sola per tutti i registri dell'anno,
all'inizio, perché il c. 3 vuole che la sequenza identifichi ogni documento anche dopo più
interruzioni; `register`: ogni registro riparte da 1 e il numero del registro entra nella
segnatura, «E2-0000001/2026»), chi apre e chiude (`principal`, all'inizio; anche `dsga`). Ogni
registro tiene il prefisso e la numerazione con cui è stato aperto.

**Dopo la revisione (integrazione).** Un registro chiuso è un atto: la migrazione 0236 ha un
trigger che rifiuta qualsiasi modifica di un registro con `closed_at` (né riaperto né richiuso con
un'altra fine) e uno che rifiuta nuove registrazioni in un registro chiuso. La webapp mostra i
pulsanti per aprire e chiudere a chi ha un ruolo tra quelli scelti dalla scuola
(`GET school/emergency-protocol-settings`), non a ruoli fissi.

**Perché.** È un obbligo della norma per ogni AOO; senza, un guasto ferma il protocollo o porta a
registrazioni senza numero. Prefisso e numerazione dipendono dal manuale di gestione della scuola.

**Da verificare.** Il formato del numero di emergenza previsto dal manuale di gestione della
scuola (prefisso, numero del registro); se il responsabile del servizio è solo il dirigente o
anche il DSGA; se le registrazioni di emergenza vadano anche nel registro giornaliero del giorno
del riporto con il numero di emergenza (oggi il CSV giornaliero mostra solo il numero ordinario).

## 2026-11-08 — Presenze del personale: foglio firme, rilevatore o entrambi (PERS-13)

Le presenze del personale ATA stanno nel registro, con tre tabelle di atti (`staff_schedules`,
`staff_clock_ins`, `staff_attendance_closings`), i badge (`staff_badges`) e le richieste di riposo
compensativo (`staff_rest_requests`). Niente è fisso nel codice: la scuola sceglie in
`/school/staff-attendance-settings` (presidenza e DSGA, perché è materia di contrattazione
integrativa) se le presenze vengono dal foglio firme trascritto dalla segreteria, dalle timbrature
del rilevatore (file o API) o da entrambi (all'inizio entrambi, come per le firme delle supplenze
del SUB-7); la franchigia sulle ore mancanti del giorno (0), lo straordinario minimo (0) e a
blocchi (1 minuto), le chiusure che sono giorno libero (all'inizio solo la festa del patrono; le
feste nazionali sempre). Una correzione a mano è sempre possibile, con il motivo.

Il giorno si compensa (lavorate meno dovute): chi entra tardi ed esce più tardi non deve nulla;
il ritardo si mostra comunque. Un giorno senza timbrature o con un'entrata senza uscita non diventa
un debito da solo: è un'anomalia che la segreteria corregge prima di chiudere il mese. La chiusura
del mese scrive nella banca delle ore (`hour_bank_entries`, già dei docenti) le ore mancanti come
`owed` e lo straordinario come `recovered`, senza nuovi valori dell'enum; riaprire il mese annulla
la chiusura e i suoi movimenti. Il riposo compensativo si chiede dallo sportello dal credito e lo
concede chi decide le domande dello sportello per quella persona (`staffRequestDecider` e
`staffDecisionGround` del CONF-1, con le deleghe datate del PERS-5): il DSGA per i ruoli ATA che la
scuola gli affida, il dirigente o il vicario per i docenti, il dirigente per il DSGA. Concesso,
diventa un `owed` nella banca e toglie i suoi minuti dall'orario dovuto di quel giorno. Un mese
chiuso non cambia: né richiesta né concessione di riposo in un mese chiuso (`month_closed`).

Il rilevatore entra con un «driver» di formato (`CLOCK_FILE_FORMATS`, oggi `csv`: badge; data;
ora; verso) e con `POST staff-attendance/clock-ins/batch` per chi spinge le timbrature via API;
un'importazione prende ogni timbratura una volta sola (indice unico), quindi ricaricare un file
non raddoppia nulla.

**Da verificare.** I formati dei rilevatori più diffusi (un verso scritto 0/1 oggi è rifiutato riga
per riga); il termine del CCNL per recuperare i ritardi (fine del mese successivo: oggi la scadenza
a due mesi della banca delle ore); l'autorizzazione preventiva dello straordinario (oggi accreditato
solo alla chiusura del mese); la lettura della franchigia (un ammanco fino a N minuti non è dovuto);
le chiusure prefestive (all'inizio non sono giorno libero); se il riposo compensativo vada al
protocollo come le altre domande dello sportello.

## 2026-11-08 — Valutazione d'impatto del rischio di dispersione; la scuola sceglie chi vede i segnali (STAT-1)

**Contesto.** I segnali di rischio di dispersione (`dropoutRisk`, 21/10) danno un livello a ogni
studente, quasi sempre minore, su tutte le classi: valutazione su larga scala di interessati
vulnerabili, per cui il GDPR (art. 35) chiede una valutazione d'impatto prima dell'uso. Chi li
leggeva era fisso nel codice: i docenti della classe e l'amministrazione.

**Decisione.** La valutazione d'impatto è in `docs/compliance/dpia-rischio-dispersione.md`: la
scrive il fornitore come responsabile (art. 28, par. 3, lett. f), la completa e la firma la scuola
con il parere del DPO. Come misura, la scuola sceglie chi vede i segnali: colonna
`schools.risk_dropout_audience` (`class_teachers` all'inizio, come prima; `coordinator` =
coordinatore della classe e presidenza; `presidenza`; `off` = non si calcolano), campo
`dropoutAudience` del gruppo `RISK` (`GET/POST school/risk-settings`), regola
`mayReadDropoutRisk` in `packages/domain/src/statistics.ts`. `GET classes/:id/statistics/risk`
ha in più `shown`: a chi legge la classe ma non è tra i lettori risponde `shown: false` con
l'elenco vuoto, senza calcolare nulla; `GET statistics/school` ha `dropoutShown` (con `off`,
`dropoutHigh` è 0). La cambia la presidenza da «Parametri della scuola»; ogni modifica è in
`audit_log` (`school.risk_settings`). Migrazioni 0239-0240.

**Perché.** Minimizzazione (art. 5, par. 1, lett. c) e scelta del titolare: quanti docenti
devono vedere un livello di rischio lo decide la scuola dopo la sua valutazione, non il codice.

**Compatibilità.** Campo facoltativo in scrittura: un client che non lo manda lascia la scelta
della scuola. Valori enumerati che si aggiungono; un valore sconosciuto vale come il più stretto.
Il cruscotto del docente (`/me/today`, «studenti a rischio» per frequenza e media) resta com'è:
non usa `dropoutRisk`.

**Da valutare.** Valore iniziale più stretto (`coordinator`) se il DPO lo chiede; registrare le
letture dei segnali; informativa a studenti e famiglie.

**Da verificare.** Con il DPO della scuola pilota: base normativa precisa da citare, valore
iniziale dei lettori, necessità della consultazione preventiva (art. 36), riesame periodico; che
i riferimenti citati (WP248 rev. 01, provvedimento del Garante n. 467 dell'11/10/2018) siano
ancora in vigore.

## 2026-11-08 — Immagini di produzione: due Dockerfile, utente non root, controllo senza Docker (OPS-1)

Due immagini dalla radice del repository: `docker/api/Dockerfile` (API, worker e migrazioni sulla
stessa immagine, cambia solo il comando) e `docker/web/Dockerfile` (server `standalone` di
Next.js). Base `node:22-bookworm-slim` (glibc: nessuna sorpresa con i binari nativi), pnpm alla
versione di `packageManager`, installazione con lockfile congelato; nel runtime solo le
dipendenze di produzione, codice di proprietà di root e processo come `node` (uid 1000), unica
cartella scrivibile quella degli allegati locali. `NEXT_PUBLIC_API_URL` entra nel pacchetto del
browser alla costruzione: un'immagine web per indirizzo dell'API. `pnpm docker:check`
(`scripts/check-dockerfiles.mjs`) controlla i Dockerfile dentro `pnpm check` senza demone né rete:
tag fissi, ultimo stadio non root con `HEALTHCHECK`, ogni `package.json` del workspace copiato,
versioni allineate a `package.json`. Per l'installazione in proprio `docker/compose.production.yml`
con Postgres, ClamAV e ruoli creati con password da variabili d'ambiente; Postgres si dichiara
pronto solo via TCP (durante l'initdb il server temporaneo ascolta solo sul socket) e l'API parte
dopo che ClamAV ha caricato le firme.

## 2026-11-08 — Il client TypeScript si genera dall'OpenAPI, senza dipendenze, ed è nel repository (CLI-1)

Il client (`packages/client`) si genera dal documento che l'API serve su `/docs-json`, con un
generatore nostro di circa 260 righe invece di openapi-typescript/openapi-fetch: il documento usa
solo la parte di JSON Schema che `z.toJSONSchema` produce, e un pacchetto senza dipendenze non
porta catene di fornitura in un servizio da certificare. I corpi e le query validati con
`ZodValidationPipe` entrano nell'OpenAPI dallo stesso schema zod, così il client e chi genera il
proprio sanno cosa manda ogni rotta. `packages/client/src/paths.ts` generato è nel repository e un
test senza database fallisce se non corrisponde al codice: chi cambia una rotta rigenera
(`pnpm --filter @registro/client generate`). Nelle risposte i valori enumerati restano aperti
(`| (string & {})`), perché l'API ne aggiunge e i client devono tollerarli. Gli allegati
(`POST /attachments`) sono byte grezzi: l'OpenAPI li descrive come application/octet-stream, il
client li accetta come `Blob`, `ArrayBuffer` o `Uint8Array` e li manda così come sono. La
pubblicazione su npm resta da decidere.

Da verificare: con più schede in parallelo `paths.ts` va in conflitto; si risolve rigenerando
dopo il merge, mai a mano. Se pesa troppo, l'alternativa è non versionarlo e generarlo nel `build`.

## 2026-11-08 — `publiccode.yml` controllato in `pnpm check`, il validatore ufficiale prima di pubblicare (PUB-1)

Il file per il catalogo Developers Italia segue lo standard 0.4 con l'estensione italiana 1.0.
`pnpm check` lo controlla senza rete con `scripts/check-publiccode.mjs` (chiavi obbligatorie,
liste chiuse di categorie e ambiti, lunghezze, file locali), senza dipendenze nuove: il
validatore ufficiale (publiccode-parser, Go, in Docker) verifica anche gli indirizzi, quindi
passa solo con il repository pubblico, e resta il controllo di riferimento prima della
pubblicazione (`docs/releasing.md`). I valori che servono all'umano (indirizzo del repository,
contatti) restano `TODO` e sono avvisi, non errori. Categorie scelte: `learning-management-system`,
`communications`, `document-management`, `data-collection` (la lista non ha una voce per i
registri scolastici); `it.piattaforme` dichiara SPID, CIE e pagoPA, non ANPR né app IO. Il
lettore YAML dello script è provato da `scripts/check-publiccode.test.mjs`, che gira in `pnpm test`.

Da verificare: titolare del software (PA con `it.riuso.codiceIPA` o persona/azienda);
`maintenance.type` (internal, contract o community); `legal.mainCopyrightOwner`; SPID, CIE e
pagoPA a `true` senza adesione (AUTH-4, PAG-1): se il catalogo vuole solo integrazioni in
produzione vanno a `false`; categorie dello script contro
https://yml.publiccode.tools/categories-list.html; se il catalogo chiede lo standard 0.5.

## 2026-11-09 — Segnatura di protocollo con i codici della scuola (PROT-7)

**Fonte.** DPR 445/2000, art. 55; Linee guida AgID sul documento informatico (2021), allegato 6;
IndicePA per i codici.

**Decisione.** Codice IPA, codice dell'AOO e codice del registro sono scelte della scuola:
colonne `schools.protocol_ipa_code`, `protocol_aoo_code`, `protocol_register_code` (gruppo
`PROTOCOL_SEGNATURA` di `criteria.ts`, `GET`/`POST /school/protocol-segnatura-settings`), vuote
all'inizio: il registro non propone codici, perché un codice inventato sarebbe una segnatura
falsa. Le scrivono il dirigente e il DSGA, responsabili del servizio di protocollo (come
`protocol.cancel`); le legge il personale. `checkSegnaturaCodes` (dominio) li controlla come
codici e li scrive come la segnatura (IPA in minuscolo, AOO e registro in maiuscolo).
Alla registrazione i codici in vigore si copiano sulla riga (`protocol_entries.segnatura_*`,
tutti o nessuno, senza `GRANT UPDATE`): correggere i codici non riscrive le segnature già date.
Il vincolo «tutti o nessuno» chiede i tre codici `is not null`, perché in un `CHECK` un confronto
con `null` passa. Le registrazioni di prima dei codici restano senza segnatura (`null`). La
registrazione e `GET /protocol/entries/:id` restituiscono `segnatura` (timbro) e `segnaturaXml`;
gli elenchi solo il timbro; `GET /protocol/entries/:id/segnatura.xml` scarica il file. Di una
registrazione riservata il timbro lo vede ogni lettore del protocollo, l'XML (oggetto e impronta)
solo chi la legge. L'XML resta in forma ridotta: va verificato contro lo XSD ufficiale prima di
scambiare documenti con un'altra AOO (decisione del 2026-10-21).

Da verificare: le registrazioni di prima dei codici restano senza segnatura (timbrarle dopo è una
scelta della scuola, non una correzione silenziosa); lo XSD ufficiale dell'allegato 6; chi scrive i
codici (oggi dirigente e DSGA: se una scuola affida il protocollo a un altro responsabile, il gruppo
si allarga con un ruolo); il timbro testuale (separatore « - » e ordine di PROT-2) diventa un
parametro della scuola se le scuole ne chiedono un altro.

## 2026-11-08 — Avviso alla famiglia di un documento da firmare (PLAN-4)

Quando una versione di PEI, PDP o PFI è approvata, la notifica `plan_to_sign` (in fondo a
`NOTIFICATION_KINDS`) va a chi la firma: i tutori che possono agire sul registro (mai chi è escluso
da un provvedimento del tribunale; per lo studente maggiorenne come ha deciso la scuola e lo
studente stesso, FAM-1) e lo studente per il suo PFI, come in `POST student-plans/:id/sign`: le due
strade usano la stessa regola del dominio (`planSigners`), così chi è avvisato è chi può firmare.
Porta solo l'id del documento e lo studente: mai il tipo né il contenuto, che rivelano la salute
(dati particolari, art. 9 GDPR); l'email e la schermata delle preferenze dicono solo «Un documento
da firmare». Il worker ricontrolla alla consegna che il tutore possa ancora agire, come per gli
altri tipi. Per quali tipi di documento avvisare è una scelta della scuola: molte firmano il PEI su
carta alla riunione del GLO e non vogliono che la famiglia lo cerchi nel registro. `kinds` in
`/school/plan-sign-notice-settings` (colonna `schools.plan_sign_notice_kinds`, tutti e tre
all'inizio), lo cambia la presidenza; un tipo tolto si firma lo stesso, senza avviso. Il modo
(subito, riepilogo, mai) segue le preferenze della persona e i predefiniti della scuola (CONF-3).

Da verificare: se la famiglia va avvisata a ogni fase (iniziale, verifica intermedia, verifica
finale) o solo alla prima (oggi a ogni approvazione, perché ogni versione approvata si firma; se
serve, è un'altra opzione dello stesso gruppo); se lo studente maggiorenne debba firmare, e quindi
essere avvisato, anche il suo PEI o PDP (oggi solo il PFI: cambiarlo tocca `planSigners`).

## 2026-11-08 — Firma del piano dello studente maggiorenne e presenti del GLO (PLAN-5)

Lo studente maggiorenne legge e firma da sé ogni suo piano (PEI, PDP, PFI): la firma ha
`role: 'self'` in `student_plan_signatures`, quella dei genitori `role: 'guardian'`. Se firmano
anche i genitori di un maggiorenne lo decide la scuola (`schools.adult_plan_signers`:
`student` oppure `student_and_guardians`, all'inizio il secondo, che conserva quello che il
registro faceva prima); firmano comunque solo i genitori che vedono ancora il registro del figlio
(scelta dello studente, FAM-1, e regola della scuola). La regola è nel dominio
(`planSignerRole`), la scelta in `/school/plan-signature-settings`. All'integrazione con PLAN-4
anche l'avviso `plan_to_sign` usa `planSignerRole` (prima `planSigners`, che non conosce l'età):
chi è avvisato resta chi può firmare, quindi lo studente maggiorenne è avvisato di ogni suo piano
e i suoi genitori solo se la scuola li tiene tra chi firma. Nel menu dello studente la pagina dei
piani compare come «I miei piani» (da minorenne «Il mio PFI»): l'API decide che cosa legge.

I presenti all'approvazione di un PEI non si copiano: sono i presenti registrati nella riunione
che l'ha approvato (`meeting_attendance`, bloccata con il verbale approvato), compresi i
componenti senza account. Questi hanno nome e `qualification` («Specialista ASL») in
`body_members`, ripresa nelle presenze alla convocazione: non serviva una tabella nuova, perché
`body_members.user_id` era già facoltativo. La migrazione 0247 assegna `role = 'self'` alle firme
già prese dallo studente sul suo PFI prima della colonna.

**Da verificare**: chi firma il PEI di uno studente maggiorenne (D.I. 182/2020, art. 3 e
modello di PEI; c.c., art. 2): senza amministratore di sostegno o tutore, la capacità è dello
studente e i genitori non hanno più la responsabilità genitoriale; con un amministratore di
sostegno o un tutore firma lui (oggi è un `guardian` con relazione `legal_guardian`). Se la
lettura è questa, il valore iniziale giusto sarebbe `student`.

## 2026-11-08 — Promemoria delle scadenze dei piani (PLAN-6)

Prima di una scadenza di PEI, PDP o PFI ancora aperta (nessuna approvazione della fase) parte
una notifica di tipo nuovo `plan_deadline`, una volta sola per scadenza: lo ricorda la tabella
`plan_deadline_reminders` (studente, anno, tipo, fase, data), solo aggiunta. Una scadenza che la
scuola sposta è un'altra data e ha il suo promemoria. Quanti giorni prima e a chi lo decide la
scuola, in Parametri: `schools.plan_reminder_days` (14 all'inizio, 0 = il giorno stesso, `null` =
nessun promemoria) e `plan_reminder_to` tra referente per l'inclusione (solo PEI e PDP, come per
l'elenco delle scadenze), coordinatore della classe, tutor del PFI (solo PFI) e dirigente;
all'inizio referente e coordinatore. Mai alla famiglia, mai il contenuto del piano. Arriva solo
sui canali dove la persona riceve subito (`remind()`, come il promemoria dei colloqui): nel
riepilogo della sera potrebbe arrivare tardi. Lo stesso caso d'uso gira ogni giorno nel worker
(audit `system`, elenco delle scuole da `registro_schools_with_running_year()`) e a richiesta
della presidenza (`POST /plan-deadlines/reminders`). Se per una scadenza non c'è ancora nessuno da
avvisare (nessun coordinatore, nessun referente) non si registra e si riprova il giorno dopo; lo
stesso per una scuola il cui giro fallisce, senza fermare le altre. In `POST
/school/plan-deadlines` ogni campo lasciato fuori resta com'è, così il blocco del promemoria non
riscrive le scadenze lasciate al registro.

**Da verificare** con la scuola: i 14 giorni e i destinatari di partenza; con più referenti per
l'inclusione (per plesso) oggi li avvisa tutti.

### 2026-11-08 — PFP degli studenti-atleti: riconoscimento, tutor e motivo sportivo (PLAN-8)

Il PFP è un tipo nuovo di piano (`pfp` in `student_plan_kind`): stesse versioni, approvazione
del consiglio di classe e firma della famiglia del PFI, nessun dato sanitario, lo legge e lo
firma anche lo studente (`sharedWithStudent`, che vale anche per l'avviso `plan_to_sign` di
PLAN-4 e per la firma del maggiorenne di PLAN-5). Si scrive solo per uno studente che la
presidenza ha riconosciuto studente-atleta per l'anno (`student_athletes`): disciplina, livello,
tutor scolastico (docente della classe, come il tutor del PFI) e tutor sportivo esterno con nome e
società soltanto, senza account né accesso al registro (minimizzazione; il nome resta fuori da
`audit_log`). Le misure (assenze per gare e allenamenti, verifiche programmate, didattica a
distanza) sono sezioni del PFP scritte dal consiglio, non misure compensative o dispensative.
Le scelte che dipendono dalla nota annuale del Ministero o dal collegio sono della scuola
(`GET/POST school/student-athlete-settings`, blocco in Parametri): i livelli sportivi accettati (il
registro ne suggerisce cinque), se il motivo sportivo della giustificazione è solo per gli
studenti-atleti riconosciuti (predefinito sì) e per quali motivi si propone la deroga al
coordinatore (predefinito: la gara, non l'allenamento). La deroga resta una decisione del
coordinatore o della presidenza nell'accettazione, come prima. Quali motivi offrire nel modulo
della famiglia lo dice l'API (`GET students/:id/justification-motives?date=`, con la stessa regola
di `POST justifications`), non la webapp: così la scelta della scuola vale anche nel modulo e un
riconoscimento di un altro anno non offre un motivo che poi verrebbe rifiutato. Il PFP entra tra i
tipi avvisati di `plan_sign_notice_kinds` per le scuole nuove (predefinito `{pei,pdp,pfi,pfp}`);
una scuola già creata lo aggiunge in Parametri.

**Da verificare**: le sezioni del PFP e i cinque livelli suggeriti con la nota ministeriale
dell'anno; la firma del tutor sportivo (oggi sul documento cartaceo o sulla piattaforma
ministeriale); se per il minorenne basta la firma della famiglia; nessuna scadenza del PFP tra le
scadenze dei piani (la data la fissa la nota); le deroghe le delibera il collegio (DPR 122/2009,
art. 14, c. 7). I motivi fissi del modulo (`REASONS` in `apps/web/src/components/family.tsx`)
restano nel codice: scheda nuova per farli diventare un parametro della scuola.

### 2026-11-08 — Avviso pagoPA stampabile e ricevuta: la scuola è l'ente creditore, il QR lo fa il registro (PAG-3)

**Decisione.** L'avviso di pagamento (`GET /payment-notices/:id/document`) e la ricevuta
(`GET /payment-notices/:id/receipt`) esistono in PDF A4, da stampare o conservare, e in JSON
(`?format=json`) per la webapp e i client: la famiglia lo apre sul telefono con il codice QR o lo
scarica e lo stampa. L'ente creditore è una scelta della scuola (`GET`/`POST
/school/payment-settings`: nome stampato, `null` = il nome della scuola; codice fiscale a 11 cifre;
codice CBILL; contatti dell'ufficio; CBILL e contatti lasciati fuori in scrittura restano come
sono), la scrivono il DSGA e il dirigente; senza codice fiscale l'avviso non si stampa
(`creditor_missing`). Il codice QR contiene
`PAGOPA|002|<codice avviso>|<CF ente>|<importo in centesimi>` (specifiche dell'«Avviso di
pagamento» di PagoPA S.p.A.), livello di correzione M, almeno versione 4 (33×33 moduli). Il PDF
segue le sezioni dell'avviso pagoPA (oggetto, ente creditore e destinatario, quanto e quando, dove
pagare, bollettino con QR, codice avviso, CF ente, CBILL) con `pdf-lib` come la pagella.

**Perché.** Senza avviso stampabile chi non usa l'app IO o l'home banking non può pagare in posta,
in banca o dal tabaccaio. Il codice QR è generato da un codificatore puro scritto nel dominio
(`packages/domain/src/qr-code.ts`, ISO/IEC 18004, modo byte, versioni 1–10, sul modello del
codificatore di riferimento di Project Nayuki, MIT) invece di una dipendenza nuova: poche centinaia
di righe, nessun dato che esce dal server, provato con i vettori dello standard e letto da un
lettore di codici vero (BarcodeDetector di Chrome) per tutti i livelli e le versioni 1, 2, 4, 6–8
e 10. Un avviso pagato non si ristampa (`notice_paid`: c'è la ricevuta), uno annullato nemmeno
(`notice_cancelled`). La ricevuta è l'attestazione della scuola di ciò che il partner ha
comunicato; la ricevuta telematica pagoPA resta al canale con cui si è pagato.

**Da verificare.** Il formato del QR (contenuto, livello M, versione 4 minima) sul documento
ufficiale in vigore: sono costanti dello standard (`PAGOPA_QR`, `pagoPaQrPayload` in
`packages/domain/src/payment-documents.ts`). Il modello grafico ufficiale (logo pagoPA con le sue
regole d'uso, logo dell'ente, misure del bollettino) e il bollettino postale con Data Matrix non ci
sono. Il codice fiscale della scuola si controlla solo per 11 cifre (il valore dei test
`80012345678` non ha la cifra di controllo giusta). Chi scrive il creditore (DSGA e dirigente, non
la segreteria che emette gli avvisi) è da confermare. I caratteri fuori da WinAnsi escono «?» nel
PDF, come nella pagella: servirà un font incorporato per tutti i PDF.

### 2026-11-08 — Rimborso di un avviso pagato: un atto sull'avviso, fuori da pagoPA (PAG-6)

Un avviso pagato si rimborsa con `POST payment-notices/:id/refund` (chi ha `payments.manage`):
motivo, giorno del bonifico, importo (vuoto = tutto) e riferimento del bonifico (CRO/TRN)
facoltativo. Il rimborso è un atto da conservare: si registra una volta, sulle colonne
`refund_*` di `payment_notices`, e l'avviso resta pagato (`paid_at` e ricevuta non cambiano), con
lo stato nuovo `refunded` (valore aggiunto a `PAYMENT_STATUSES`; i client tollerano gli stati che
non conoscono). Il denaro torna al pagatore con un bonifico della scuola, fuori da pagoPA: al
partner di pagamento non si chiede niente e la posizione resta pagata presso di lui (con il
driver finto in sviluppo e nei test). Nel riepilogo `paidCents` resta l'incassato (rimborsati
compresi) e `refundedCents` dice quanto è tornato indietro. La famiglia riceve la notifica
`payment`. La funzione di guardia `registro_guard_payment_notice()` è sostituita (0256): un avviso
pagato cambia solo per registrare il suo rimborso, una volta, e un avviso rimborsato o annullato
non cambia più. Scelte della scuola (regolamento dei contributi del Consiglio d'istituto), in
`GET/POST /school/refund-settings` (presidenza), un gruppo separato da `payment-settings` di PAG-3
(si potranno unire): `partialAllowed` (rimborso anche parziale, sì all'inizio, per le spese di un
viaggio già sostenute) e `transferReferenceRequired` (no all'inizio). Da verificare: se il
rimborso debba passare dal partner tecnologico (storno o rimborso pagoPA) invece che da un
bonifico, e se serva un numero di protocollo o un mandato di pagamento collegato.

### 2026-11-08 — Messe a disposizione: modulo pubblico, conferma dall'email, cancellazione sul posto (PERS-10)

Chi non è in graduatoria offre la disponibilità da `/scuole/<codice>/mad`, senza accesso. Le
scritture del modulo sono del sistema (`actorKind: 'system'`, nessun autore) sotto le policy della
scuola trovata con `registro_public_school`; il CORS delle rotte `/public/schools/:codice/mad`
ammette anche POST, sempre senza credenziali, perché il modulo può stare sul sito della scuola.
Contro i robot: il limite per indirizzo delle pagine pubbliche, un campo nascosto, al più tre MAD da
confermare per email. Il browser tiene una chiave per allegare il curriculum (una volta, PDF/DOCX/
ODT, controllato dall'antivirus); il token di conferma lo crea il worker quando manda l'email e se
ne conserva solo l'impronta. La conferma registra un protocollo in entrata riservato nella classe
del titolario scelta dalla scuola (VII.1 all'inizio), a nome della persona che la scuola indica o
del dirigente in carica, perché `protocol_entries.registered_by` vuole un utente; una nuova MAD
confermata della stessa persona sostituisce la precedente. Le scelte sono della scuola
(GET/POST school/mad-settings): modulo chiuso finché la presidenza non lo apre, 12 mesi di conservazione,
48 ore per confermare, 24 per rispondere a una convocazione, curriculum e data di nascita
obbligatori, telefono facoltativo, ordine di arrivo, informativa e dichiarazione proposte dal
registro. Scaduto il periodo (o mai confermata) il worker svuota i dati personali sul posto
(`erased_at`): restano la riga con le classi di concorso e il protocollo, e `audit_log` non contiene
mai i dati della persona. La regola «mai cancellare un atto» vale per il protocollo; la MAD come
dato personale segue la limitazione della conservazione (GDPR art. 5, par. 1, lett. e).

All'integrazione, dalla revisione: una MAD con i dati già cancellati non si annulla più
(`mad_erased`, prima un 500 dal trigger); la classe del titolario scelta deve esistere nel titolario
della scuola o in quello predefinito (`protocol_class_missing` al salvataggio, non alla prima
conferma); chi protocolla le MAD deve tenere il protocollo **oggi** (incarico in corso, al
salvataggio e alla conferma: se non lo tiene più, la registrazione va al dirigente in carica);
`schools.mad_registrar_id` ha la chiave esterna su `users`. Nel modulo pubblico, se il curriculum
non si allega, si riprova solo l'allegato con la stessa chiave invece di mandare un'altra MAD.
Da verificare: periodo di conservazione, campi obbligatori e informativa (DPO); testo della
dichiarazione (norma); registrazione a nome del dirigente rispetto al manuale di gestione
documentale (in alternativa un `registered_by` di sistema in `protocol_entries`, scelta dell'umano).

### 2026-11-08 — Flussi ibridi: mattoni comuni, tabelle per flusso (HYB-1)

Ogni flusso della scuola è ibrido, carta e registro: la scuola sceglie per ogni passo `register`,
`paper` o `both` (`ActChannel`), e l'atto su carta si registra con autore e data, si annulla con
motivo. Invece di una tabella unica di «firme su carta» per tutti i flussi, ogni flusso ha la sua
tabella fatta allo stesso modo (`paperRecordColumns()`, `standingRecordIndex()`), perché ognuna
ha la sua chiave esterna nella stessa scuola, la sua RLS e i suoi dati in più (data del foglio,
genitore che ha firmato) e alcune contengono dati particolari (PEI, PDP). In comune sono il
dominio (`actProgress`, `checkPaperRecord`), i contratti (`PaperRecordSchema`,
`ActProgressSchema`), l'aiuto dell'API (`apps/api/src/common/paper-records.ts`) e il foglio
stampabile (`PrintSheet`). L'atto fatto nel registro vince sempre su quello di carta e resta
visibile anche se la scuola poi sceglie la sola carta. Le supplenze (SUB-7) sono passate sopra
questi mattoni senza cambiare comportamento. L'ora nel piè di pagina del foglio («Stampato il …
alle …») si prende all'evento `beforeprint` del browser (con `flushSync`, prima che la pagina
vada in stampa), non al caricamento: vale per il pulsante e per Ctrl+P, e sul server il piè di
pagina resta vuoto, così non c'è differenza di idratazione.

### 2026-11-08 — Moduli e uscite tra carta e registro (HYB-2)

Un modulo (anche l'autorizzazione di un'uscita) si risponde nel registro o sul tagliando stampato,
come sceglie la scuola (`schools.consent_answer_channel`: `register`, `paper`, `both`, all'inizio
`both`). Il tagliando firmato lo registra la segreteria: diventa una risposta in `consent_responses`
con `respondent_role = 'paper'` (valore aggiunto, `responded_by` = chi l'ha registrato), e i dati
del foglio (data scritta, genitori che hanno firmato o studente maggiorenne) stanno in
`consent_paper_answers`, un registro di carta di HYB-1. Così la risposta su carta vale come quella
nel registro dappertutto (conteggi, partecipanti autorizzati, pagamenti) senza toccare chi legge le
risposte. Il foglio si giudica dalla data scritta: firmato fra la pubblicazione e la scadenza, si
può registrare anche dopo; anche chi può firmare (maggiore età, tutele) si calcola a quella data,
sia nell'elenco dei firmatari (`paper-signers?on=`) sia nella registrazione. Con `all_guardians`
accettare vuole la firma di ogni genitore che può agire, al massimo le due righe del tagliando;
rifiutare basta uno, come nel registro. Annullare il tagliando annulla anche la risposta; la revoca
della famiglia dal registro annulla anche il tagliando. Gli accompagnatori assumono l'obbligo di
vigilanza (C.M. 291/1992) con un tocco nel registro (`trip_companion_commitments`) o sul foglio
registrato dalla segreteria (`trip_companion_paper_commitments`); la scuola sceglie dove
(`trip_companion_commitment`) e se la presidenza approva solo quando gli accompagnatori richiesti
l'hanno assunto (`trip_approval_needs_commitment`, all'inizio sì: lo chiede la scheda). Dopo
l'approvazione l'impegno non si ritira né si annulla.

### 2026-11-08 — Circolari tra carta e registro (HYB-3)

La presa visione di una circolare e l'adesione che chiede (uno sciopero) si danno nel registro o
sul foglio che gira in sala docenti o sta in portineria: la scuola sceglie per ciascuno dei due
passi `register`, `paper` o `both` (all'inizio `both`, gruppo `COMMUNICATIONS`, blocco in
`/segreteria/circolari`). Vale solo per le circolari numerate: le comunicazioni dei docenti alle
famiglie restano nel registro. «Firmato sul foglio» è una tabella sua
(`communication_paper_reads`, un destinatario alla volta, annullabile con motivo), non una
colonna di `communication_recipients`, perché la presa visione del registro (`read_at`) è scritta
una volta e protetta da trigger, e quella su carta deve potersi annullare. Chi ha già preso
visione nel registro non firma il foglio (la segreteria non può segnarlo). Le adesioni raccolte
su carta stanno in `communication_adhesions` come quelle del registro, con `recorded_by`: si
aggiungono, vale l'ultima; per uno sciopero le registra solo chi gestisce il personale
(`staff.admin`), come per leggerle. Il foglio stampato dice chi ha dichiarato nel registro, mai
che cosa. Con la sola carta il registro non chiede né presa visione né adesione e le rifiuta
(`read_on_paper`, `adhesion_on_paper`); il sollecito non va a chi ha firmato il foglio. La
scansione del foglio è un allegato `circular_sheet` della circolare, non pubblico ai destinatari.

### 2026-11-08 — Giustificazioni: libretto o registro, la scuola sceglie (HYB-4)

La scuola sceglie dove si giustificano le assenze (`schools.justification_channel`, un
`ActChannel` di HYB-1 nel gruppo `REGISTER`): nel registro, sul libretto (o sul modulo stampato),
o tutti e due, che è il valore iniziale perché è il comportamento di prima. Una giustificazione
scritta dalla famiglia con il suo accesso è `channel = register`; una scritta da un docente della
classe o dalla segreteria è sempre di carta (`paper`): il docente non firma per la famiglia, la
registra. Per questo una richiesta del personale senza i dati della carta (client di prima) resta
valida, di carta, con il firmatario non noto; con il solo registro è rifiutata
(`paper_justification_disabled`). Il firmatario è una tutela della stessa scuola che può
giustificare (stessa regola di `guardianMayAct`, quindi anche le scelte del maggiorenne di
FAM-1) oppure lo studente, solo se maggiorenne il giorno dell'assenza; la data scritta non può
essere dopo oggi. Le colonne nuove stanno in `justifications` e non in una tabella di carta a
parte (diversamente da SUB-7) perché qui l'atto di carta è la giustificazione stessa, non la
firma di un atto fatto altrove. Canale, carta e firmatario non si riscrivono: si annulla con
motivo (`POST justifications/:id/cancel`) e si scrive di nuovo. Il motivo resta fuori da
`audit_log`, perché può dire di salute (il motivo sportivo di PLAN-8 sì, come prima).

### 2026-11-08 — Deleghe, permessi e uscite della famiglia tra carta e registro (HYB-5)

Tre atti della famiglia si fanno nel registro o sul modulo di carta, come sceglie la scuola
(`/school/family-act-settings`, all'inizio tutti e due): la delega al ritiro, la richiesta di
permesso permanente e la richiesta di uscita anticipata del giorno. Il modulo di carta lo registra
la scuola con il genitore che l'ha firmato e la data scritta sopra (`signed_by`/`signed_on` della
delega, `requested_by`/`signed_on` delle richieste), l'autore resta in `audit_log`, si annulla con
motivo, la scansione è un allegato facoltativo; quella della delega, con la copia del documento,
la vedono solo la segreteria e i docenti della classe (chi controlla l'uscita). Le richieste
hanno tabelle proprie (`standing_permission_requests`, `early_exit_requests`) invece di una
tabella di «carte» di HYB-1, perché sono atti nuovi della famiglia con una decisione, non firme
di un atto della scuola. Il permesso lo decide la presidenza e, concesso, diventa un
`standing_permission` come quelli di sempre; l'uscita la decidono i docenti della classe quel
giorno e la presidenza, o solo la presidenza se la scuola lo sceglie (`early_exit_deciders`).
L'uscita registrata cita la richiesta (`attendance_events.early_exit_request_id`, una valida per
richiesta) ed è autorizzata come `guardian_request` da chi l'ha chiesta; registrarla accoglie la
richiesta che attende. Nel registro chiede chi può giustificare (genitore o studente maggiorenne).
All'integrazione (9/11) una richiesta si decide una volta sola anche con due decisioni insieme:
l'aggiornamento è condizionato (`decision` e `cancelled_at` vuoti) e, se non cambia una riga,
risponde `already_decided` e annulla l'intero atto (il permesso già inserito compreso); il
trigger `registro_guard_family_request_decision` rifiuta nel database di riscrivere una decisione
o di decidere una richiesta ritirata.

### 2026-11-08 — PEI, PDP e PFI firmati nel registro o su carta (HYB-6)

La famiglia prende visione o firma una versione approvata nel registro, con il proprio account, o
sulla versione stampata (al tavolo del GLO, in segreteria). La scuola sceglie per ciascun piano
(PEI, PDP, PFI e PFP) se usa il registro, la carta o tutti e due (all'inizio tutti e due, come
prima), e quando una versione è «firmata»: basta una firma (all'inizio) o servono tutte quelle di
chi firma. La firma su carta la registra chi tiene i dati particolari (`students.special`), con la
data scritta sul foglio, in una tabella propria (`student_plan_paper_signatures`, mattoni di
HYB-1); la firma nel registro diventa annullabile con motivo e non si cancella mai; per permettere
di rifirmare dopo un annullamento il vincolo «una firma per persona e versione» diventa «una firma
valida» (0267: si toglie `student_plan_signatures_unique` e si mette un indice unico parziale più
largo, nessuna riga cambia). La scansione del foglio è un allegato facoltativo del piano. Lo
studente firma su carta senza bisogno di un account (il firmatario è il ruolo `self`, non un
utente). All'integrazione (9/11) sopra PLAN-5: la scelta tra carta e registro ha un endpoint
proprio (`GET/POST /school/plan-signature-channel-settings`, gruppo `PLAN_SIGNATURE_CHANNELS`) accanto a
quello di PLAN-5 su chi firma per un maggiorenne (`GET/POST /school/plan-signature-settings`), il ruolo del
firmatario è quello di PLAN-5 (`guardian`\|`self`, non un nuovo `student`), i firmatari attesi
seguono `planSignerRole` (lo studente maggiorenne per ogni suo piano; i genitori di un maggiorenne
solo se la scuola lo prevede) e si aggiunge il PFP di PLAN-8 (`schools.plan_signature_pfp`). Da
verificare: se un PEI o un PDP vuole la firma di un genitore o di entrambi (art. 316 e 337-ter
c.c.; D.I. 182/2020), oggi il parametro `quorum` della scuola, all'inizio `any`.

### 2026-11-08 — Organi collegiali e scrutini tra carta e registro: la prima firma chiude il verbale (HYB-7)

Presenze delle riunioni, verbali (di seduta e di scrutinio) e tabellone seguono la regola dei flussi
ibridi (HYB-1): la scuola sceglie per ciascuno registro, carta o entrambi (all'inizio entrambi), e se
il tabellone lo firmano tutti i docenti del consiglio (all'inizio sì). Nel registro ogni convocato si
segna presente con un tocco il giorno della riunione; il segretario registra le presenze dal foglio
firmato, e la riga dice come è stata presa (`source`). Verbale e tabellone si firmano nel registro
(presidente e segretario; per il tabellone anche ogni docente per sé) oppure la segreteria registra
«firmato su carta» con la data del foglio, annullabile con motivo e con la scansione allegata. La
prima firma, in un modo o nell'altro, approva il verbale: da lì è bloccato come prima dopo
l'approvazione, e annullare la firma su carta non lo riapre (un atto non si riapre). Le firme nel
registro sono tabelle a parte, solo in aggiunta, una per atto (riunione, scrutinio, tabellone),
come le firme su carta di HYB-1. La rotta di approvazione resta per compatibilità; la webapp la
mostra solo a chi firma su carta. All'integrazione (9/11): la firma come presidente è un atto
personale, la mettono solo chi presiede (il presidente dell'organo, il coordinatore per il consiglio
di classe e lo scrutinio) o la presidenza, mai la segreteria (`chair_signer_required`), che registra
invece «firmato su carta»; con `boardTeachersSign` falso l'API rifiuta la firma di un docente sul
tabellone (`teachers_do_not_sign`), non solo la vista. Le presenze per punto di DEL-2 restano accanto
a `source`. Da verificare: se una firma «con un tocco» basti per verbali e tabellone o serva una
firma elettronica qualificata o avanzata (CAD art. 20-21); chi firma come segretario quando l'organo
non ne ha uno nominato.

### 2026-11-08 — Provvedimenti e note tra carta e registro (HYB-8)

Sopra i mattoni di HYB-1, la scuola sceglie in «Parametri» (presidenza) per tre passi — la
comunicazione del provvedimento alla famiglia, il ricorso all'organo di garanzia, il «visto»
delle note — se si fanno nel registro, su carta o in tutti e due i modi (all'inizio tutti e due:
vale l'uno o l'altro), e quali note chiedono il «visto» (nessuna, le disciplinari, tutte quelle
che la famiglia vede; all'inizio le disciplinari, quelle che di solito si fanno firmare sul
diario). Nel registro la presa visione è una riga per persona con data e ora, che non si cambia
(`disciplinary_measure_views`, `note_views`, come `communication_recipients.read_at`); la
prende un genitore che può agire sul libretto o lo studente maggiorenne. Su carta la segreteria
(chi ha `students.special`) stampa la lettera con la ricevuta e registra «consegnato e firmato»
con il giorno e chi ha firmato (un genitore dell'elenco o un nome scritto), annullabile con
motivo e con la scansione facoltativa; registra i ricorsi arrivati su carta o via PEC con il
giorno di presentazione, che è quello che conta per il termine di `checkAppeal`, non il giorno in
cui si registra. Il «visto firmato sul diario» lo segna un docente della classe. Una presa visione
nel registro vince sulla carta e resta mostrata anche se poi la scuola sceglie solo la carta. La
notifica del provvedimento alla famiglia resta com'era, qualunque sia la scelta. Il termine del
ricorso continua a contare dalla decisione (REG-8 deciderà se dalla comunicazione).
All'integrazione (9/11): migrazioni 0271-0272, SQL generato uguale a quello atteso. Da verificare:
termine del ricorso dalla comunicazione (DPR 249/1998, art. 5) invece che dalla decisione, e i 15
giorni come parametro della scuola (REG-8); «visto» chiesto all'inizio solo per le note
disciplinari; lo studente minorenne non conferma per la famiglia; la lettera non dice i giorni.

### 2026-11-08 — Domande del personale su carta (HYB-9)

Ferie, permessi, congedi, malattia e sciopero si presentano nel registro da chi li chiede oppure
sul modulo di carta consegnato in segreteria, che la segreteria registra per conto della persona
con la data di consegna (`staff_requests.channel = 'paper'`, `submitted_on`, `recorded_by`): è
quella data, non il giorno della registrazione, che conta per il preavviso del CCNL. La domanda di
carta è protocollata, notificata e decisa come le altre; il richiedente la vede fra le sue. La
decisione si dà nel registro come prima oppure si registra «decisa su carta» con chi ha firmato
(`decided_by`, che quel giorno doveva averne il potere: la scelta della scuola o una delega in
vigore) e la data scritta sul modulo (`decided_on`), registrata da `decision_recorded_by`. La scuola
sceglie dove si presentano e dove si decidono (`schools.staff_request_submission`,
`schools.staff_request_decision`: registro, carta o entrambi; iniziale entrambi) nel gruppo
`STAFF_LEAVE` (`/school/staff-leave-settings`), con un blocco in `/segreteria/parametri`. Nessuna
tabella nuova: la domanda di carta è la domanda stessa, non una registrazione accanto all'atto
come le firme delle supplenze; dai mattoni di HYB-1 si riusano `ActChannel`, `actChannelOf`,
`checkPaperRecord` e `PrintSheet` (modulo stampabile per tipo con il saldo residuo). La segreteria
annulla con motivo una domanda di carta solo finché attende la decisione, come il ritiro del
richiedente; la scansione è un allegato `staff_request` che la segreteria mette e legge solo sulle
domande di carta. Quando la scuola decide su carta, `GET staff-requests/paper` dà alla segreteria
anche le domande nate nel registro ancora in attesa, così la decisione firmata si registra anche
per quelle, e la pagina di chi decide non offre più Accogli/Respingi se la scuola decide solo su
carta. All'integrazione (9/11): migrazioni 0273-0274, SQL generato uguale a quello atteso; unita
con PERS-11 (le richieste di certificato non si decidono, neanche su carta) e PERS-12 (il decreto
di una domanda di carta cita il giorno di consegna). Da verificare: se la decisione su carta debba
avere un proprio numero di protocollo in uscita (oggi sì) o quello scritto a mano sul modulo; un
limite alla data di consegna nel passato (oggi solo «non dopo oggi»), che sarebbe un parametro di
`STAFF_LEAVE`.

### 2026-11-08 — Colloqui e pagella tra carta e registro (HYB-10)

La scuola sceglie, con i mattoni di HYB-1, dove si prenota un colloquio (`meetingBooking`: la
famiglia nel registro, il personale per una richiesta sul diario o per telefono, o tutti e due) e
dove vale la presa visione della pagella (`reportCardReceipt`: conferma nel registro, consegna
firmata registrata dalla segreteria, o tutte e due); all'inizio tutte e due. Il gruppo si chiama
`MEETING_REPORT_CARDS` (`GET/POST /school/meeting-report-card-settings`): il nome
`family-act-settings` era già di HYB-5, e gli endpoint pubblici non si rinominano. La prenotazione
per conto resta una riga di `meeting_bookings` del genitore, con `booked_by`: così capienza,
regole dei colloqui generali, disdetta, notifica e promemoria restano gli stessi; il docente
prenota solo nei suoi orari, la segreteria in tutti. «Colloquio avvenuto» è una colonna scritta
una volta (`held_at`, guardia nel database), non un atto annullabile: un errore resta e si spiega.
La presa visione nel registro è una riga per persona (ogni genitore può confermare, conta la
prima); la consegna su carta è una tabella per flusso come vuole HYB-1, con chi ha firmato (un
genitore o lo studente maggiorenne) e la data del foglio, una sola valida per pagella, annullabile
con motivo, scansione facoltativa. Chi ha visto nel registro resta «nel registro» anche se poi la
scuola sceglie la sola carta.

### 2026-11-08 — Registro di classe su carta: l'ora, non la lezione; l'appello come atto (HYB-11)

La firma su carta di un'ora si registra sull'ora (classe, giorno, ora, docente, materia) e non
sulla lezione del registro, perché nei giorni senza rete la lezione nel registro spesso non c'è:
la tabella `lesson_paper_signatures` non tocca `lesson_signatures`, così l'ora conta come firmata
nei cruscotti dove la scuola usa la carta senza diventare la firma del docente, che può ancora
firmare nel registro e vince (HYB-1). La scuola sceglie dove si firmano le ore (all'inizio solo
nel registro, come prima) e chi salva l'appello al punto di raccolta (all'inizio il docente o la
segreteria): `schools.lesson_signature_channel`, `schools.evacuation_roll_call_channel`, blocco
«Registro su carta» nei parametri. L'appello di evacuazione è un atto (`evacuation_roll_calls`):
l'API ricalcola chi era atteso a quell'ora, il docente o la segreteria spuntano i presenti, i
mancanti sono il resto; si collega alla prova `evacuation_drill` della classe se annotata, si
annulla con motivo. Gli id degli studenti sono in array (controllati dall'API sull'iscrizione del
giorno), non in una tabella figlia: l'appello non si modifica, si annulla e si rifà. All'integrazione
(9/11): «firmata sul foglio» vale solo per chi è nel personale della scuola in quel giorno (inizio e
fine del ruolo), e l'elenco degli appelli di un periodo controlla l'accesso al registro della classe
giorno per giorno, non solo l'ultimo.

### 2026-11-08 — Le assenze nelle ore di una materia (REG-9)

Chiesto dall'umano: il docente vede con semplicità le assenze di uno studente nelle proprie ore.
Il conteggio è una funzione pura del dominio (`subjectAbsences`, `packages/domain/src/subject-absences.ts`)
sulle lezioni della materia nella classe, non una tabella: per ogni lezione non annullata, per il
gruppo dello studente e mentre è iscritto, lo studente è assente tutta l'ora con l'assenza del giorno
o l'assenza oraria in quell'ora; fuori classe per un'attività della scuola (PCTO, uscita) è presente;
un'entrata posticipata o un'uscita anticipata costano i minuti prima o dopo l'orario (con l'orario
delle campanelle) o, senza orario, le ore intere prima dell'ora di entrata o dall'ora di uscita.
«Le mie ore» sono le lezioni della materia della cattedra nella classe, chiunque le abbia firmate
(supplenze e compresenze incluse), come le ore di assenza per disciplina della pagella.
Scelta della scuola (`schools.subject_absence_*`, `/segreteria/parametri`): da quanti minuti un'ora
persa in parte conta intera (all'inizio mai: si contano i minuti) e se sotto la soglia i minuti
contano; se la pagella mostra le ore per materia (all'inizio sì). La validità dell'anno resta sui
minuti (DPR 122/2009), qualunque sia la scelta. Le famiglie non leggono ancora il conteggio per
materia. Pagella: periodo dello scrutinio intermedio, tutto l'anno fino alla fine del periodo per
lo scrutinio finale. All'integrazione (9/11): migrazioni 0279-0280 (tre colonne di `schools` e il
loro `GRANT UPDATE`); da verificare con l'umano e il collegio: soglia dell'ora persa in parte,
sospensione senza assenza registrata, assenza oraria lunga contata solo nella sua ora, entrata o
uscita senza orario né ora a costo zero, ore su carta (HYB-11) contate come svolte.

## 2026-11-09 — Sedute online: evidenze di connessione separate dall'appello

**Decisione.** Link HTTPS facoltativo alla convocazione (`body_meetings.online_url`), nei dettagli
riservati ai lettori della seduta; aprirlo non segna presenti, oggi non si modifica dopo la
convocazione. Resoconti Meet/Teams importati **manualmente** come CSV con mapping esplicito,
anteprima e conferma dell'occorrenza da chi importa: nessun OAuth, credenziale o chiamata alle API
dei fornitori. L'URL può essere riusato e un file del giorno sbagliato non è sempre rilevabile.
Guida operativa e fonti ufficiali: `docs/meeting-connections.md`.

Due tabelle con RLS (0281-0282), `meeting_connection_reports` e `meeting_connection_entries`:
metadati e righe normalizzate solo in aggiunta; il resoconto si annulla una volta con autore,
data e motivo. Abbinamenti fissati all'importazione per email esatta dell'account del registro
(`trim` e minuscolo), mai per nome o alias; l'email non garantisce identità verificata né account
istituzionale: lo verifica la scuola. La 0283 aggiunge `comparison_snapshot`, solo array di
`{ attendanceId, connection }`, per fissare anche gli stati dei convocati ambigui o senza account.
La lettura non consulta email correnti né riabbina gli account: aggiorna solo `present` e `source`
dall'appello attuale. Nessun backfill per i report precedenti (default `[]`): non si inventa una
riconciliazione passata dalle email di oggi. Per gli eventuali import di sviluppo precedenti si
annulla e reimporta se serve il confronto. Orari con al massimo 6 cifre frazionarie nei secondi,
rappresentabili esattamente in PostgreSQL; precisioni superiori rifiutate, non arrotondate.
Nessuna somma dei duplicati, nessuna durata dedotta dagli
estremi, dato mancante `null`, non zero. Nessun effetto su appello, assenze, numero legale, firme,
delibere o verbali; import ammesso anche dopo l'approvazione senza riaprire l'atto.

**Perché.** I fornitori descrivono connessioni, non attenzione o permanenza fisica: Meet può
aggregare più rientri senza tutti gli intervalli; Teams può omettere partecipanti o tempi secondo
policy, opzioni e disponibilità. «Non trovato» non prova assenza o frode (ospiti, accessi
telefonici, account diversi, report incompleti). Un tracciato canonico nostro e un mapping non
sono una promessa di import nativo universale; tenere evidenza e decisione umana separate evita
di attribuire al report il valore dell'appello di HYB-7.

**Minimizzazione.** Il CSV grezzo non resta nel registro: restano mapping, righe, nome del file e
SHA-256 del testo ricevuto, non una firma o una garanzia di autenticità del fornitore. L'originale
si conserva dove e per quanto autorizzato dalla scuola; la funzione non è conservazione a norma.
Report, metadati e stampa solo per presidente, segretario e amministrazione che può gestire le
presenze e leggere la seduta; resta il controllo aggiuntivo del GLO. Anteprima, import, letture e
annullamento in `audit_log` con soli id, provider, hash e conteggi, mai email, CSV, nome del file
o URL. Non si copiano i dati della videochiamata negli audit degli atti.

**Scartato per questo passo.** Integrazione automatica con Google/Microsoft prima di verificare
permessi, tenant e licenze; abbinamenti dedotti dai nomi; durate sommate o usate come soglia fissa
di presenza. Le integrazioni automatiche e gli alias/note sulle anomalie hanno schede distinte
(`docs/tasks/FUP-77.md`, `docs/tasks/FUP-78.md`) e non sono disponibili oggi.

**Da verificare con scuola e DPO.** Regolamento delle sedute telematiche e valore dell'evidenza
accanto all'appello; base giuridica e informativa; scelta dei dati minimi e dei soggetti
autorizzati, soprattutto per il GLO; tempi e modalità di conservazione/scarto di originali,
copie, righe, audit e stampe (nessuna politica dedicata di scarto implementata). Sul tenant vero:
licenze, policy, chi scarica i report e quali dati sono effettivamente disponibili, senza assumere
un elenco di licenze valido per tutte le scuole. Restano aperte le verifiche sulle firme di HYB-7.

## 2026-11-10 — Connettori delle videoconferenze opzionali e rinviati

**Decisione dell'umano.** I connettori automatici restano un TODO (`docs/tasks/FUP-77.md`):
non si implementano ora e non bloccano il flusso manuale. Il repository open source deve servire
istituti diversi, senza dipendere dalla scuola dell'autore o imporre una piattaforma. Meet e
Teams non sono un elenco chiuso: Zoom, Cisco Webex e altri fornitori sono candidati da verificare,
non supporto gia disponibile. Ogni futuro connettore avra configurazione e autorizzazioni per
scuola e riutilizzera il confronto comune; si sviluppa un fornitore alla volta.

**Perche.** Le integrazioni richiedono verifiche specifiche di API, permessi, dati disponibili
e manutenzione. Meglio un flusso manuale documentato e una scheda contribuibile che dichiarare
supporto automatico non realizzato. Il CSV resta utilizzabile anche senza autorizzare servizi
esterni; non sono introdotte dipendenze o modifiche al codice per questa decisione.

**Sviluppo e attivazione.** Un tenant di scuola non e un prerequisito per codice e test simulati.
Servira un ambiente esplicitamente autorizzato per dichiarare verificato il collegamento reale;
ogni istituto valuta con il DPO finalita, dati minimi e conservazione prima dell'attivazione.
Questa precisazione aggiorna il perimetro di FUP-77 senza promettere API equivalenti fra fornitori.

## 2026-11-20 — Un motore solo per i documenti della scuola: modelli con versioni (DOC-1)

**Decisione dell'umano.** «Va automatizzato qualsiasi processo di compilazione documenti e invio a
segreteria didattica»: un motore di modelli, non una funzione per documento
(`docs/plans/2026-11-20-documenti-automatici.md`). DOC-1 fa solo i dati del modello.

**Come.** Due tabelle nuove con RLS: `document_templates` (nome, ambito, dove si applica, ritiro
con motivo) e `document_template_versions` (solo in aggiunta: definizione e scelte). Un modello non
si modifica e non si cancella: si aggiunge una versione, o lo si ritira; un modello ritirato non
prende versioni nuove (trigger) e libera il suo nome. La definizione (sezioni ordinate, campi
tipati, obbligatorio sì/no, fonte facoltativa per campo o sezione) e le scelte (chi compila, chi
riceve, firme, canale, protocollo, albo, visibilità, scadenza proposta) sono controllate nel dominio
(`packages/domain/src/document-templates.ts`), con codici stabili e il percorso del problema, tutti
insieme. Valori iniziali per ambito: compila chi l'ambito suggerisce, riceve la segreteria
didattica, firma l'autore, solo registro, niente protocollo né albo, legge solo autore e
destinatari, nessuna scadenza. Ogni scelta è della scuola, versione per versione.

**Scelte tecniche.** L'ambito è un enumerato Postgres (si aggiunge con `ALTER TYPE … ADD VALUE`);
chi compila, firme, canale e visibilità sono testo controllato dal dominio, così un valore nuovo
non chiede di riscrivere un vincolo. Le fonti dei dati sono codici con la forma di DOC-2
(`teaching.topics`); finché il catalogo non c'è si controlla solo la forma
(`knownSources` facoltativo). L'albo vuole il protocollo (ALBO-4). Gli ordini di scuola sono un
elenco locale con i valori proposti in ORD-1 (TODO di ORD-2, che porta il vocabolario vero); gli
indirizzi sono id di `courses` controllati dall'API dentro la scuola (niente chiave esterna su un
array). Gestiscono i modelli i ruoli con `register.admin` (presidenza e segreteria); li legge tutto
il personale (`staff.member`), che deve compilarli.

**Rinviato.** Modificare nome, descrizione e dove si applica un modello in uso (oggi solo con un
modello nuovo); chi approva (DOC-5); compilare (DOC-3); campagne e scadenze vere (DOC-4); il
catalogo delle fonti (DOC-2).

## 2026-11-20 — Il foglio delle supplenze per i collaboratori scolastici (SUB-9)

**Decisione dell'umano (20/11).** Il registro serve tutte le utenze: docenti, amministrativi,
studenti, genitori e anche i collaboratori scolastici per le supplenze. Il foglio del giorno è in
sola lettura e mostra solo chi copre cosa.

**Come.** `GET /cover-sheet` legge il cruscotto della presidenza (`CoverService.dashboardIn`, le
stesse regole, nessuna copia) e lo restringe: classe, aula, ora, chi arriva, vigilanza, entrate e
uscite. Mai chi è assente, i motivi, le materie o i candidati. Chi lo vede è un gruppo di
parametri (`COVER_SHEET` in `apps/api/src/school-settings/criteria.ts`): profili ATA (all'inizio
collaboratori scolastici e DSGA), plesso o istituto (all'inizio il plesso, dal plesso del ruolo in
`memberships.campus_id`; un ruolo senza plesso vale per tutto l'istituto), «classe vigilata da me»
e collegamenti senza account (all'inizio spenti). La presidenza vede tutti i plessi ma non segna la
vigilanza, che è di chi vigila.

**Collegamento della portineria.** Un collegamento per plesso, con un codice di 192 bit casuali
(32 caratteri base64url) mostrato una volta sola; il registro tiene solo lo SHA-256
(`cover_sheet_links.code_hash`). Cambiare il codice annulla il vecchio. Il codice sta dopo `#`
nell'indirizzo della webapp (`/scuole/<codice meccanografico>/supplenze#<codice>`), quindi il
server web non lo riceve; la pagina lo manda all'API nel percorso di
`GET /public/schools/:ministryCode/cover-sheet/:code`, che registra nei log solo lo schema della
rotta, risponde `no-store` e ha il limite per indirizzo di tutte le rotte `/public/`. Ogni
apertura è una riga di `audit_log` del sistema (`cover_sheet.public_open`, senza codice): per
questo la pagina pubblica si aggiorna ogni due minuti, quella con l'account ogni minuto.

**Scartato.** Un account condiviso della portineria (credenziali che girano); il codice in una
query o in un header (finirebbe nei log del server web o vorrebbe un'eccezione CORS); i nomi
degli assenti sul foglio dei collaboratori, che il foglio firme della presidenza invece conserva.

## 2026-11-20 — La base degli strumenti: `packages/ui`, `packages/tool-kit`, tre app statiche (TOOL-0)

**Decisione dell'umano (18-20/11).** Verifica, supplenze e orario sono app nuove di questo
repository, che vivono da sole (browser, file JSON con versione, Google Drive `drive.file`, niente
account né database nostro, pubblicabili come sito statico) e si collegano al registro con PRV-2
quando sono fuori; aspetto e gesti dai vecchi strumenti, controlli accessibili comuni.

**Come.** I controlli dei form, i blocchi e il toast della web passano in `packages/ui` (sorgente,
`transpilePackages`), con i loro fogli (`controls.css`, `blocks.css`) che leggono solo variabili
del tema: la web tiene il suo tema in `globals.css` e importa i fogli nell'ordine di prima
(`globals.css`, `controls.css`, `blocks.css`, `screens.css`), così non cambia aspetto; ogni
strumento mette le sue variabili in `theme.css` sopra `tokens.css` neutro. `packages/tool-kit`
ha il collegamento (PKCE con WebCrypto, `state`, ritorno solo a una pagina dello strumento, token
in `sessionStorage`), il salvataggio (copia nel browser a ogni modifica, file `estia-tool` con
`tool` e `version` e migrazioni, Drive con Google Identity Services caricato solo a richiesta),
l'avviso «modifiche non salvate su file» e la cornice. `apps/orario` è il modello; `apps/verifica`
e `apps/supplenze` sono uguali, con nome, permessi e tema loro.

**Scelte tecniche.** Configurazione per pubblicazione alla build (`NEXT_PUBLIC_*`, validata con
zod, tutti gli errori insieme; senza valori lo strumento lavora da solo), non a runtime: un sito
statico non ha server, e un registro scelto da un parametro dell'indirizzo aprirebbe al phishing.
L'API aggiunge `GET /client/me` (per chi lavora lo strumento, con qualsiasi permesso) e
`POST /client/disconnect` («Scollega» chiude l'accesso nel registro, in `audit_log`). I permessi
crescono per strumento (`TOOL_KINDS`, `TOOL_SCOPES`: `substitutions.read`,
`substitution_proposals.write`, `timetable.read`, `timetable_proposals.write`; migrazione 0289 che
allarga il vincolo), e la presidenza registra uno strumento partendo dai permessi del suo tipo.

**Rinviato.** Le rotte `/client/…` dei permessi nuovi (TOOL-1, TOOL-2); il consenso oggi accetta
solo docenti; la pagina `/collega` parla ancora di voti per ogni strumento; gli strumenti dentro
il registro con la sessione (TOOL-3, `sessionClient` è pronto); la pubblicazione automatica su
GitHub Pages.

## 2026-11-20 — «Verifica»: le regole in `packages/test-paper`, i voti da fuori come proposte (TOOL-4)

**Come.** Le regole della prova (sette tipi di esercizio, punti, voto dalla linea per la
sufficienza o dalle fasce, fila B con un seme, versione semplificata, correzione, formule in un
piccolo LaTeX disegnato in MathML) stanno in un pacchetto L0 senza dipendenze, che gira nel
browser e potrà usare il registro. `writeGrade` scrive il voto come il docente («6½», «7-» con i
valori della scuola) e un test lo rilegge con `parseGrade` del dominio: una sola lettura del voto,
quella del registro. Il file di «Verifica» passa alla versione 2 (prova, griglia, scala,
elaborati numerati senza nomi), con la migrazione dalla 1.

**Registro.** Da fuori (PRV-2) la scala della scuola arriva da `GET /client/grading` (nuova, con
il permesso `grade_proposals.write`, in `audit_log`) e i voti vanno come proposte, i punti solo se
il docente li spunta e la scuola li tiene. Da dentro il registro (TOOL-3,
`NEXT_PUBLIC_REGISTER_SESSION_API_URL`) lo strumento usa le rotte del registro con la sessione
(agenda, iscritti del giorno, scala) e scrive i voti con `POST /grades` dopo un dialogo di
conferma: è il docente che li scrive, con il suo accesso, come a mano. Allegare la prova (PRV-1)
si fa da dentro con `POST /attachments`; da fuori si salva il file e lo si allega nel registro.

**Scartato.** Proposte con la sessione (la tabella `grade_proposals` vuole un accesso di uno
strumento: servirebbe una migrazione); un permesso nuovo per allegare da fuori (cambierebbe il
vincolo dei permessi); fasce della scuola nel registro (da decidere con l'umano: oggi le sceglie
il docente, con valori iniziali modificabili).

## 2026-11-20 — «Supplenze» da sola e collegata: lo stesso motore del registro (TOOL-2)

**Come.** Il cruscotto da solo usa `coverDay()` (`packages/domain/src/cover-day.ts`): gli stessi
passi di `CoverService.dashboardIn` su dati semplici (orario della settimana, docenti, ore a
disposizione con i tipi della scuola, assenze e classi fuori del giorno, scelte fatte). I pezzi che
prima stavano solo nell'API ora sono nel dominio e li usano tutti e due: che cosa lasciano di
un'ora le lezioni di un docente (`teacherHourState`), se un compresente tiene la classe
(`coTeacherCovers`), dove è il docente attorno all'ora (`hourPosition`); classifica, motivi e ore
contese restano `rankCandidates`, `coverReasons`, `contestedHours`, con i criteri della scuola come
parametro. Lo strumento importa i file con le regole del registro (`parseTimetableRow`,
`timetableClashes`, le colonne `TIMETABLE_COLUMNS`; le righe di sostegno sono in compresenza e
contano solo per il docente) e un JSON con versione (`estia-supplenze-scuola`, chiavi italiane).
Le app degli strumenti importano i file del dominio per percorso (`@registro/domain/src/cover-day`),
non l'indice, che porta `node:crypto` nel browser.

**Collegata.** `GET /client/cover` dà il cruscotto del registro (`dashboardIn`, senza motivi delle
assenze, in `audit_log` come `client.cover.read`) a chi ha `substitutions.read` e un ruolo della
presidenza; lo strumento lo mostra con le stesse righe e gli stessi fogli, in sola lettura, e
manda a nominare nel registro («Nomina nel registro»). La presidenza senza cattedra può
collegare solo «Supplenze»: all'integrazione con TOOL-1 la regola è diventata una riga di
`SCOPE_CAPABILITY` (i permessi delle supplenze a `teaching` o `presidenza`).

**Rinviato.** Le proposte di supplenza dallo strumento al registro (`substitution_proposals.write`
non apre ancora una rotta: servono una tabella delle proposte e la conferma nel cruscotto); il
foglio dei collaboratori scolastici dello strumento non ha la «classe vigilata da» (è del
registro, SUB-9).

## 2026-11-20 — «Orario» da solo e con il registro (TOOL-1)

**Come.** L'app `apps/orario` usa il motore del registro dai file di `packages/domain` (mai
dall'indice, che porta `node:crypto` nel browser): `solveTimetable` in un worker, `swapHours` per
gli scambi, `prepareSolverInput` dietro `prepareWorkbook`. Il lavoro dello strumento
(`timetable-workbook.ts`) ha i nomi, i plessi e i fogli; l'orario generato si tiene per cattedre
(non per le lezioni di un giro), così sopravvive a un cambio di dati che non le tocca, come
`carryLocks`. Il motore guadagna tre regole, tutte facoltative e scelte di chi compila: ore buche
massime al giorno per docente (rigida), ore libere per cambiare plesso (rigida, con il plesso della
classe e dell'aula) e un tempo massimo della ricerca (`search.stoppedBy`); senza di esse il
generatore del registro dà gli stessi orari di prima.

**Chi si collega.** I permessi dell'orario sono dell'ufficio (`register.admin`), non del docente:
`SCOPE_CAPABILITY` in `packages/domain/src/client-access.ts` dice per ogni permesso chi lo dà (una
qualunque delle capacità elencate; le supplenze anche alla presidenza, TOOL-2), e
valgono sia il consenso sia ogni chiamata (`ClientTokenGuard`). Chi legge i dati del generatore nel
registro manda anche la bozza: è una proposta, la pubblica solo la presidenza.

**Bozza dallo strumento.** `POST /client/timetable/drafts` manda le ore per classe e cattedre; il
registro prepara il suo input dai dati di oggi, rifiuta ore che non sono sue lezioni o lezioni con
ore mancanti (`placementsFromDraftHours`), ricontrolla le regole (`evaluateTimetable`) e salva una
bozza `done`. Nessuna migrazione: la tabella `timetable_drafts` basta; chi l'ha mandata è in
`audit_log` (`client.timetable_draft.create`, con lo strumento).

**Nomi.** I nomi dei docenti che arrivano dal registro restano nella pagina
(`apps/orario/src/lib/register-names.ts`): il file e la copia del browser li tengono vuoti; per
rivederli si rileggono i dati del registro.

**Rinviato.** Il segno «mandata da Orario» nell'elenco delle bozze del registro (oggi solo
nell'audit); l'XML di aSc Orari (ORA-7); `/segreteria/orario/generatore` dentro il registro con lo
strumento (TOOL-3); un'esportazione che il registro importi anche per compresenze e lezioni
contemporanee nella stessa classe (oggi «Manda come bozza»).

## 2026-11-20 — Identità SPID e CIE solo per codice fiscale; nessuna password scelta da altri; secondo fattore per ruolo (SEC-1, SEC-2, SEC-4)

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, A1, A2, M2).

**SPID e CIE: il codice fiscale è obbligatorio per legarsi a una persona (SEC-1).** Delle due
strade della scheda (collegamento in attesa che la segreteria conferma, oppure codice fiscale
obbligatorio) scelta la seconda, per tutti i ruoli e non solo per genitori e studenti:
un'identità senza codice fiscale è rifiutata (`tax_code_missing`) e una persona trovata per email
ma senza codice fiscale non si lega (`tax_code_not_registered`). Il codice lo registra la scuola
dai documenti che ha (`POST /members` con `taxCode`, `POST /members/:userId/tax-code`, l'account
dello studente da `students.tax_code`). Scartato il collegamento in attesa: la segreteria avrebbe
confermato il codice che dichiara chi tenta l'accesso, cioè lo stesso dato dell'attacco (una
casella condivisa da due genitori); scriverlo dai documenti è un controllo vero. Scartato anche
`updateUserInfoOnLink` di Better Auth: riscrive nome ed email a ogni collegamento.
- **Collegamenti già fatti**: chi era collegato prima (stesso gestore e stesso `sub` in
  `auth_accounts`) salva il codice al primo accesso (fiducia al primo uso: quel collegamento
  esisteva già) e da allora è vincolato. Se un collegamento di prima era sbagliato, questo non lo
  scopre: lo valuta il DPO (SEC-22, punto 6).
- **Una scuola sola scrive il codice**: solo se è l'unica scuola della persona
  (`tax_code_other_school`), mai sopra un codice presente, mai il codice di un altro. Altrimenti
  la segreteria di una scuola potrebbe legare il proprio SPID a un docente che insegna anche
  altrove (la stessa rottura dell'isolamento di A2). Per chi ha ruoli in più scuole e nessun
  codice resta una procedura di chi gestisce gli account (scheda SEC-1, punto aperto).
- **Un'identità per tipo**: indice unico parziale su `auth_accounts (user_id, provider_id)` per
  `spid` e `cie`; una nuova (cambio di gestore SPID, nuovo `sub`) sostituisce la vecchia: lo
  Stato ha già garantito che è la stessa persona, con lo stesso codice.
- **Registro**: ogni evento dell'accesso (`identity.link`, `identity.unlink`,
  `identity.tax_code_bind`, `password.set`, `second_factor.*`) va in `audit_log` di **ogni**
  scuola dove la persona ha un ruolo oggi (`apps/api/src/auth/auth-audit.ts`), perché il login
  non conosce la scuola. Una scrittura che fallisce va nel log dell'applicazione e non blocca
  l'accesso.

**Password: invalidate, non segnate da cambiare (SEC-2).** `POST /members` rifiuta `password`
con `password_not_accepted` (non la ignora: il client deve sapere che parte un invito). Per le
password già scelte da un amministratore scartato il «cambio al prossimo accesso»: chi l'ha
scelta la conosce e potrebbe entrare per primo e cambiarla lui. Sono invalidate
(`auth_accounts.password_invalidated_at`, l'hash resta: niente si cancella) e la persona ne sceglie
una dall'invito, che toglie il segno. Riconoscerle: non c'è una colonna che dica chi l'ha scelta.
Le password scritte dall'API (`findOrCreateUser`) e dagli script sono nate con l'orologio del
database (`now()`, microsecondi) nello stesso insert dell'account e non sono più cambiate
(`created_at = updated_at`); quelle che la persona ha scelto da un invito Better Auth le scrive
con l'orologio di Node (millisecondi: microsecondi multipli di 1000) o aggiorna la riga. Un caso
su mille di password dell'ufficio con il millesimo tondo resta valida: lo dicono la migrazione,
le note di integrazione e `docs/auth.md`, e la scuola può mandare l'invito a tutti. Chi scrive
la password giusta riceve `PASSWORD_RESET_REQUIRED`, chi la sbaglia la risposta di sempre.
L'aggancio di un account esistente a una nuova scuola lascia `existingAccount` in `member.add` e
un avviso per email (`account_notice`, tipo di notifica nuovo, sempre per email e mai una
preferenza, come `invitation`); il consenso della persona è SEC-8.

**Secondo fattore: TOTP del plugin di Better Auth, per ruolo, scelto dalla scuola (SEC-4).**
Plugin `twoFactor` di Better Auth 1.7 (TOTP RFC 6238, codici di riserva cifrati, blocco dopo
tentativi falliti), tabella `auth_two_factors` visibile solo a `registro_auth`. Le passkey sono
rimandate (un plugin a parte, e il TOTP funziona su ogni telefono). La regola è un gruppo della
scuola (`SECOND_FACTOR`, `schools.second_factor_roles`), all'inizio presidenza, DSGA, segreteria
e assistenti amministrativi (`DEFAULT_SECOND_FACTOR_ROLES`): i docenti no, perché sono molti e
la scuola può aggiungerli. `SchoolContextGuard` toglie i ruoli che lo chiedono a una sessione con
la sola password (una segreteria che insegna resta docente), come già fa per il metodo; la
sessione ricorda il fattore usato (`auth_sessions.second_factor`). SPID e CIE non chiedono
niente: hanno già due fattori. Niente «ricorda questo dispositivo» (`trustDevice` è tolto): i
computer della scuola sono condivisi. La pagina `/sicurezza` sta fuori dalle pagine della scuola
perché chi non ha ancora il fattore deve raggiungerla anche senza ruoli utilizzabili; il QR lo
disegna l'API (`POST /me/second-factor/qr`), così il segreto non va a un servizio esterno. Per
`seed:dev` la scuola di prova non chiede il secondo fattore (si accende da «Parametri»); i test
dell'API segnano la sessione come se il codice fosse stato scritto (`passwordSession`), il
secondo fattore vero è provato in `apps/api/src/auth/second-factor.e2e.test.ts`.

## 2026-11-20 — La sola password non collega l'app del secondo fattore (SEC-4, revisione)

Dalla revisione avversaria di SEC-1, SEC-2 e SEC-4. Con la prima versione chi aveva rubato la
password di una persona che non aveva ancora attivato l'app (all'inizio: tutti) la attivava sul
suo telefono e da lì passava la regola della scuola: il secondo fattore non proteggeva proprio
il caso per cui c'è, e in più chiudeva fuori la persona vera.

**Scelto.** Una sessione con la sola password attiva la prima app solo nei tre giorni dopo che la
persona ha scelto la password da un collegamento arrivato alla sua email (l'invito di SEC-2, che
tutto il personale riceve dopo la migrazione 0291): la casella di posta fa da secondo canale. Fuori
da quella finestra la persona chiede il collegamento da `/sicurezza` (lo manda la stessa coda degli
inviti) oppure entra con SPID o CIE. Una sessione con la sola password non legge la chiave
dell'app, non rifà i codici di riserva e non spegne il fattore. La regola è
`secondFactorChangeRefusal` (`packages/domain/src/sign-in.ts`); il segno è una riga di
`auth_verifications`, senza migrazione.

**Scartato.** Lasciare la finestra aperta a ogni sessione (l'industria spesso lo fa, con un avviso
per email: qui l'avviso non basta perché l'account dà poteri sui minori); un codice OTP per email
del plugin (aggiunge un secondo fattore per email in tutti gli accessi, che non vogliamo); far
sbloccare l'attivazione alla segreteria (la segreteria stessa ha bisogno del fattore per agire).
Resta aperto: chi ruba la password nei tre giorni dopo l'invito può ancora collegare il suo
telefono; la persona se ne accorge al primo accesso (le chiede un codice che non ha).

**Revisione di SEC-1.** Better Auth fa entrare il titolare di un'identità già collegata
(stesso gestore e `sub`) qualunque email gli si dica: un collegamento fatto prima di SEC-1 per
sola email a un'altra persona apriva il suo account anche quando il codice fiscale dell'identità
era di una persona registrata. Ora `matchIdentity` toglie quel collegamento (`identity.unlink`,
`tax_code_of_another_person`) e fa entrare la persona del codice.

## 2026-11-20 — Sessioni, limiti all'accesso e intestazioni di sicurezza (SEC-3, SEC-5, SEC-6, SEC-13, SEC-17)

**Limiti all'accesso.** Due livelli. Per indirizzo: il limitatore di Better Auth, acceso in ogni
ambiente, con le finestre in `auth_rate_limits` (un'istruzione `INSERT … ON CONFLICT` conta e
azzera insieme: niente lettura poi scrittura che si possa scavalcare in parallelo), largo
(`SIGN_IN_RATE_LIMIT`, 30 al minuto) per una scuola dietro un solo NAT. Per account: il ponte
(`apps/api/src/auth/routes.ts`) conta le password sbagliate per email scritta, che esista o no,
in `auth_sign_in_failures`, e fa aspettare il doppio a ogni errore oltre la soglia della scuola.
Soglia, attesa e chi avvisare sono parametri della scuola; chi è in più scuole ha la scelta più
severa (`strictestLockout`). L'indirizzo è sempre `request.ip` di Fastify: il ponte toglie le
intestazioni d'indirizzo del client e scrive solo quella, quindi Better Auth non ha bisogno di
`trustedProxies` propri. `TRUST_PROXY` accetta un numero di passaggi o un elenco di indirizzi;
`true` vale `1` (fidarsi di ogni passaggio era il difetto B9).

**Sessioni.** Durata assoluta dall'accesso (`SESSION_MAX_HOURS`, 12) senza allungamento
(`disableSessionRefresh`), così vale ovunque, anche su `get-session`. L'inattività è della scuola
e la controlla `SchoolContextGuard`, che usa `auth_sessions.updated_at` come ultimo uso (scritto al
più una volta al minuto): con il rinnovo di Better Auth spento nessun altro lo tocca. Le azioni
delicate chiedono un accesso recente (`freshMinutes`) invece di una nuova autenticazione sul
posto, che resta da fare. La presidenza chiude le sessioni di un membro con una funzione
`SECURITY DEFINER` (`registro_revoke_member_sessions`), così la riga di `audit_log` sta nella
stessa transazione.

**Nome dell'autore.** Un trigger `BEFORE INSERT` su `messages` e `communications` scrive
`author_name` dal nome della persona in quel momento, qualsiasi cosa dica l'insert, e nessun grant
lo cambia: copre ogni percorso di scrittura, presente e futuro. Le righe di prima prendono il nome
di oggi, l'unico noto.

**Intestazioni.** L'API manda le sue a ogni risposta da un hook `onRequest` e `no-store` da un
`onSend` quando la rotta non ha scelto. La webapp genera un nonce per richiesta in `apps/web/src/proxy.ts`
(Next 16) e il layout radice aspetta la richiesta (`connection()`): ogni pagina si genera alla
richiesta, il prezzo della CSP con nonce. Gli stili restano `unsafe-inline` perché i componenti
usano l'attributo `style`, che un nonce non copre. HSTS lo chiede il proxy (la webapp lo manda
anche da sé in produzione).

**Scartato.** Il limite per account nella memoria del processo (non condiviso tra istanze); una
tabella di contatori per scuola (il login avviene prima di sapere la scuola); copiare il nome
dell'autore nel codice di ogni servizio (un percorso dimenticato lo perderebbe).

## 2026-11-20 — La segreteria legge il registro, non scrive gli atti dei docenti (SEC-7, SEC-14)

**Perché.** L'audit di sicurezza del 20/11 (M6, B5) ha trovato che `register.admin` (presidenza,
segreteria, DSGA, ufficio alunni) passava prima di ogni controllo sulla materia: la segreteria
metteva voti e note a proprio nome, annullava atti di altri, apriva e chiudeva scrutini e concedeva
deroghe (competenza di docenti, consiglio e collegio, DPR 122/2009 art. 14 c. 7). E l'ufficio del
personale registrava per sé timbrature e ore della banca.

**Come.** Una capacità nuova, `register.override`, solo della presidenza (aggiunta in fondo a
`CAPABILITIES`): scrive nel registro di ogni classe, annulla gli atti degli altri, deroghe,
presiede ogni consiglio. `register.admin` resta per leggere e per ciò che l'ufficio tiene davvero:
appello, ritardi e uscite al banco, giustificazioni portate su carta, trascrizione delle firme di
carta del consiglio. Chi annulla gli atti degli altri oltre alla presidenza è un parametro della
scuola (`annulOthersRoles`, fra gli uffici, all'inizio nessuno); mai un docente, che annulla i suoi.
Nessuno registra per sé presenze e ore (`own_record`), salvo che la scuola lo permetta
(`selfRecording`, all'inizio no).

**Scartato.** Togliere `register.admin` alla segreteria (le servono la struttura, l'anagrafe e la
lettura delle classi); una capacità per ogni atto (troppe, e la presidenza le avrebbe tutte).

## 2026-11-20 — Un account su più scuole, senza oracolo e con il consenso (SEC-8, SEC-9)

**Perché.** L'audit del 20/11 (M7, M8, B4): aggiungendo un'email, la scuola A scopriva se esisteva
sulla piattaforma, ne leggeva il nome scelto da un'altra scuola, provava un codice fiscale
(`tax_code_mismatch`) e agganciava la persona senza consenso. E ogni docente leggeva l'anagrafe e
le email dei membri, anche famiglie e studenti.

**Come.** L'account resta unico (un genitore con figli in due scuole), ma: `POST /members` risponde
uguale che l'email esista o no e non tocca l'account esistente; il nome è per iscrizione
(`memberships.display_name`); un account che esisteva e non ha ruoli in vigore nella scuola riceve un
**invito** (`memberships.invited_at`), in vigore solo quando la persona lo accetta dopo l'accesso
(`/me/invitations`); la riga non si cancella, si accetta o si rifiuta con la data. L'account creato
ora dalla scuola ha il ruolo subito: lì nessun dato attraversa il confine. I docenti leggono
studenti, famiglie e iscrizioni delle classi che tengono oggi, le assenze giorno per giorno.

**Scartato.** Un invito anche per gli account nuovi (migliaia di genitori con un clic in più senza
guadagno); il legame solo per codice fiscale al primo accesso SPID o CIE (dipende da SEC-1 e lascia
fuori chi entra con la password); mostrare alla scuola che un ruolo è in attesa (sarebbe di nuovo
l'oracolo).

## 2026-11-21 — Codice fiscale e account già esistenti: vince «nessun oracolo» (integrazione SEC-1 e SEC-8)

**Contesto.** SEC-1 scriveva il codice fiscale dato dalla scuola anche su un account trovato per
email senza codice, e rifiutava con `tax_code_mismatch` o `tax_code_in_use`; SEC-8 vuole che
`POST members` risponda uguale che l'email esista o no. Le due regole insieme non stanno.

**Decisione (dell'integrazione, da confermare dall'umano con SEC-19).** In `POST members`,
`POST students/:id/account`, assunzioni e passaggio di consegne il codice fiscale si scrive solo
su un account **nuovo**, e solo se nessun altro account lo ha; un account che esisteva non si
confronta e non si cambia. La risposta non ha più `existingAccount` (resta facoltativo nel
contratto per i client vecchi) e `invited` vale come per un account nuovo; `audit_log` non dice
se l'account esisteva né se il ruolo è in attesa, perché la presidenza lo legge (SEC-11). Il codice
di un membro **in vigore** si registra dopo con `POST members/:userId/tax-code` (un invito non
accettato risponde `member_not_found`), e `tax_code_other_school` conta anche gli inviti aperti in
altre scuole: un invito accettato dopo aprirebbe anche quella. Chi è invitato riceve l'avviso
`account_notice` (non il link per scegliere la password) e accetta da `GET /me/invitations`.

**Scartato.** Tenere `tax_code_mismatch` in `POST members` (dice a una scuola che l'email esiste
altrove e con quale codice); scrivere il codice sull'account esistente senza dirlo (una scuola
deciderebbe l'identità SPID di una persona di un'altra scuola: è SEC-19).

## 2026-11-20 — Il modulo MAD pubblico: file, doppioni, tetti; le push dopo l'uscita (SEC-12, SEC-20)

**Come.** I byte di un curriculum seguono la MAD: `FileStorage` ha `delete` e `list`; il worker
cancella il file prima di azzerare la riga (se lo storage non risponde la riga aspetta il giro
dopo, così una chiave non si perde mai con i byte ancora lì) e una volta al giorno cancella le
chiavi `<scuola>/mad_…` più vecchie di un'ora che nessuna offerta indica. Il curriculum non
confermato è in quarantena (la segreteria non lo apre) e se ne va con la MAD decaduta. I tetti del
giorno (invii, KB di curricula, protocollazioni automatiche, dimensione di un curriculum) sono
parametri della scuola in `POST /school/mad-settings` e si contano da `audit_log` del giorno italiano,
sotto un lock consultivo per scuola: `audit_log` è solo in aggiunta, quindi una MAD cancellata
conta ancora. Oltre il tetto 429 `mad_daily_limit` e una notifica `mad_limit` alla segreteria del
personale, una per tetto e giorno. Una conferma sostituisce solo le MAD della stessa email: con
un'altra email restano entrambe, segnalate, e l'indirizzo precedente riceve un avviso senza l'altro
indirizzo. Per le push: uscendo, la webapp toglie l'iscrizione del browser; e il worker non manda
push a chi non ha più un'iscrizione in vigore nella scuola, revocando i suoi browser
(`access_ended`) alla prima push che gli spetterebbe, perché le iscrizioni finiscono per data e
senza un evento.

**Scartato.** Una tabella di contatori per scuola (un'altra cosa da tenere allineata, e
azzerabile); spostare il file da una cartella di quarantena a quella definitiva (lo storage scrive
una volta sola); revocare le push solo a un evento di fine iscrizione (non esiste: le date passano
da sole).

## 2026-11-21 — Un invito non dà potere sull'account (revisione dell'integrazione SEC-5, SEC-6, SEC-8)

**Contesto.** Con SEC-8 una scuola che aggiunge un'email già registrata altrove crea solo un invito
(`memberships.invited_at`). Due punti contavano però qualsiasi riga di `memberships`: la funzione
`registro_revoke_member_sessions` (SEC-5) e la policy di aggiornamento di `users` (SEC-6). Bastava
scrivere l'email di una persona di un'altra scuola per chiuderle tutte le sessioni, quante volte si
voleva (e il numero chiuso diceva se l'account esisteva ed era in uso), o per cambiarle il nome
mostrato in tutte le scuole.

**Decisione.** Chiudere le sessioni e cambiare il nome valgono solo per un ruolo in vigore nella
scuola: mai invitato, o invito accettato; per le sessioni anche non terminato. Lo dicono la
migrazione `0301_sec_review_invited_members` (funzione e policy) e l'API (`404 member_not_found`,
la stessa risposta di una persona sconosciuta). Un codice sbagliato del secondo fattore dopo la password
(`/two-factor/verify-*`) è registrato in `access_log` come accesso rifiutato della persona del
tentativo, letta dal cookie della sfida, non di nessuno.

**Scartato.** Nascondere a chi invita anche la riga di `users` finché l'invito non è accettato:
gli elenchi della segreteria mostrano l'invito in attesa, e il nome scritto dalla scuola è già in
`memberships.display_name`; resta tra le cose aperte di SEC-8 (l'oracolo di `users.display_name`).

## 2026-11-21 — Gli strumenti dentro il registro usano i dati e il salvataggio del registro; importazioni e Drive solo da soli

**Decisione dell'umano (21/11).** «teachers-table importa gli orari solo in caso di repo separata.
Se vogliamo usarla nel registro deve essere integrata. Idem le verifiche: usano Drive solo se
lavorano da sole.» Ogni strumento ha quindi due modi, e ogni scheda dice quale serve:

- **dentro il registro** (integrato, con la sessione di chi è entrato): niente importazioni e
  niente Drive. I dati arrivano dal registro (orario, assenze, classi, plessi, studenti, la scala
  dei voti della scuola, il motore delle supplenze `packages/domain/src/cover.ts` e
  `packages/domain/src/cover-day.ts` dietro `apps/api/src/cover`) e il lavoro si salva nel
  registro;
- **da solo** (sito statico separato, eventualmente collegato con PRV-2): importazioni (PDF di
  Spaggiari, griglia Excel, tabellone del sostegno), Drive, file sul disco, cifratura, calendario
  condiviso.

**Perché.** Dentro il registro una seconda copia dei dati (un orario importato, un file nel Drive)
diventa una seconda verità che il registro non vede: un orario diverso da quello pubblicato, una
prova che non finisce nell'atto della verifica (PRV-1), un'assenza che non è in `audit_log`. Le
importazioni e il Drive servono a chi il registro non lo ha, ed è lì che restano. Lo dice già il
piano `docs/plans/2026-11-18-strumenti-separati.md` («dentro il registro sono strumenti di
lavoro»); TOOL-0, TOOL-4 e TOOL-2 (20/11) avevano fatto il modo da solo e quello collegato da
fuori, e per «Verifica» le letture con la sessione, ma la prova dentro il registro si salvava
ancora nel browser, su file o nel Drive.

**Come.** «Verifica» dentro il registro salva le prove del docente in un archivio del registro
(tabella per scuola con RLS, versioni solo in aggiunta, ritiro con motivo, mai cancellate), con le
immagini come allegati e il collegamento alla prova di una verifica in agenda
(`packages/domain/src/assessment-papers.ts`, PRV-1); il pannello del Drive non si mostra.
«Supplenze» dentro il registro è il cruscotto del registro
(`apps/web/src/app/(app)/segreteria/supplenze`, `apps/web/src/app/(app)/supplenze-oggi`): quello
che il vecchio strumento faceva meglio si porta lì, nel motore del dominio, e lo strumento separato
lo riceve dallo stesso motore (un solo giro, TOOL-12). Le regole della prova e del cruscotto sono
le stesse nei due modi: cambia solo da dove arrivano i dati e dove si salva il lavoro.

**Conseguenze sulle schede.** TOOL-16..47 portano la riga «Modo». Il lavoro dentro il registro
passa avanti: le schede nuove TOOL-48..TOOL-52 (archivio delle prove nel registro, «Verifica» che
lo usa, immagini come allegati, prove vecchie caricate nell'archivio, che cosa è «Supplenze» dentro
il registro), e le funzioni delle supplenze che contano nel registro (TOOL-39..TOOL-45) puntano
prima al motore del dominio e al cruscotto, poi allo strumento; TOOL-12 sale a P1. Le schede solo da
sole (importazioni TOOL-36, TOOL-37, TOOL-38; disco e condivisione TOOL-32, dove il Word serve
nei due modi; cifratura TOOL-46; calendario condiviso TOOL-47; l'archivio nel browser e nel
Drive TOOL-18) scendono a P2.
TOOL-17 resta P0: fa perdere lavoro a chi usa gli strumenti da soli.

**Aggiunte dell'umano (21/11), dentro il registro, tutte solo su comando del docente** (pulsante, anteprima,
conferma; niente di automatico senza un clic; l'AI, dove c'è, con `docs/rules/privacy-ai.md`: spenta per
iniziale, nessun nome, `actorKind: 'agent'`, la persona conferma): la prova legata al programma su proposta
(TOOL-53); «Crea i moduli», da chiarire fra la prova in linea per gli studenti e le unità del programma
(TOOL-54, umano); i materiali della classe nella Didattica, che nel registro non c'è ancora (DID-1, ripresa
e allargata); un PDF o una presentazione importati nella Didattica e trasformati in una bozza di prova
(TOOL-55).

## 2026-11-20 — Collegamenti di accessibilità, segnalazioni e pagina «Strumenti» (A11Y-16, TOOL-3)

**Accessibilità.** I tre collegamenti (dichiarazione, segnalazione, procedura presso AgID) sono un
solo componente, `apps/web/src/components/accessibility-footer.tsx`, in fondo al menu del registro,
in fondo a `/accedi` (con un `layout.tsx`, senza toccare la pagina) e in fondo a ogni pagina
`/scuole/[codice]/*` (un `layout.tsx` della cartella). Su `/accedi` la scuola non è nota: si passa
da `/accessibilita`, che la trova dal codice meccanografico. La dichiarazione si accetta solo su
`form.agid.gov.it`; la procedura è il Difensore civico per il digitale (`AGID_PROCEDURE_URL` del
dominio). Una segnalazione arriva anche senza accesso e senza contatto, come atto di sistema; la
risposta si scrive una volta (un trigger rifiuta la seconda) e la segnalazione non si cancella.
I 30 giorni sono della legge, non una scelta della scuola. L'invio della risposta per email è
rinviato.

**Strumenti.** `GET /tools` dà l'elenco: gli strumenti del repository (nome e scopo nell'API) e
ogni client che la scuola ha registrato. Lo strumento di un client si riconosce dai permessi
(`toolKindOf`: tutti dentro `TOOL_SCOPES` di un tipo), senza una colonna nuova; dove si apre viene
dal primo indirizzo di ritorno senza `/collegato/` (`toolHomeOf`). Gli accessi mostrati sono solo
quelli attivi della persona; la presidenza vede quelli di tutti in Parametri.

## 2026-11-20 — PDF taggati con PDFKit e Noto Sans incorporato (A11Y-15)

**Decisione.** I PDF dell'API (pagella, avviso e ricevuta pagoPA, certificati e dichiarazioni del
personale, decreti di assenza) si scrivono con PDFKit 0.21 (MIT, JavaScript puro come `pdf-lib`,
nessun binario né servizio esterno) con `tagged: true`, al posto di `pdf-lib`
(tolto dalle dipendenze). La base è `TaggedPdf` in `apps/api/src/common/pdf.ts`: l'elemento
`Document` come radice, `text()` per titoli e paragrafi, `table()` con `TH` (Scope Column o Row) e
`TD`, `group()` per sezioni ed elenchi, `block()` per una figura con testo alternativo, `rule()` e
`artifact()` per le decorazioni. Ogni PDF dichiara titolo (con `DisplayDocTitle`), lingua `it-IT` e
`pdfuaid:part 1` nei metadati XMP. Il font è Noto Sans regolare e grassetto (SIL OFL 1.1, dal
pacchetto npm `@expo-google-fonts/noto-sans`, risolto con `require.resolve`, quindi anche
nell'immagine Docker senza copiare file), incorporato come sottoinsieme: latino esteso e vietnamita,
niente più «?» al posto di «Ș», «Ł» o «ặ» (la funzione `encodable` non esiste più).

**Perché PDFKit e non Chromium.** L'alternativa della scheda era stampare l'HTML con Chromium:
taggato anche quello, ma un browser nel server (immagine più grande, un processo per documento,
superficie d'attacco) per cinque documenti di una pagina. PDFKit scrive l'albero dei tag, la mappa
ToUnicode e i metadati PDF/UA; l'ordine di lettura è l'ordine in cui si aggiungono gli elementi,
non la posizione sulla pagina: nell'avviso pagoPA le due colonne si leggono una dopo l'altra.

**Gli atti già emessi non cambiano.** I certificati digitali e i decreti sono salvati nello storage
con la loro impronta e si scaricano da lì: restano i PDF di prima. Un certificato su carta si
ristampa dal suo contenuto salvato (`staff_certificates.content`): dice le stesse cose, con la nuova
impaginazione. Le date del file sono quelle dell'atto, quindi lo stesso contenuto dà gli stessi byte.

**Controllo.** `apps/api/test/pdf-ua.ts` legge i PDF dell'API (oggetti, flussi, mappe ToUnicode,
albero dei tag) e verifica albero dei tag, `Marked true`, lingua, titolo, `DisplayDocTitle`, font
incorporati, nessun contenuto fuori da tag o artefatti, e che tutto il testo della pagina sia in un
elemento dell'albero; i test di ogni generatore e gli e2e degli endpoint lo usano. veraPDF non è nei
controlli (Java): il 20/11 è stato passato a mano (immagine Docker verapdf/cli, 1.30.4, profilo
`ua1`) sui cinque documenti, anche lunghi su più pagine, e passano tutti. Da quel controllo: niente
`subset: 'PDF/UA'` di PDFKit, che scrive per ogni font un `CIDSet` senza i glifi composti del
sottoinsieme (regola 7.21.4.2, il `CIDSet` è facoltativo); `pdfuaid:part 1` lo aggiunge `finish()`.
Una tabella che non sta nella pagina continua nella successiva con la riga d'intestazione ripetuta
come artefatto `Pagination`: nell'albero l'intestazione è una sola.

Per ripetere il controllo: `docker run --rm -v "$PWD":/data verapdf/cli -f ua1 --format text /data/<file>.pdf`.


## 2026-11-20 — Un catalogo solo delle fonti dei documenti, un riempimento solo (DOC-2)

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

## 2026-11-21 — I documenti da un modello sono documenti del registro come gli altri (DOC-3)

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

## 2026-11-21 — Consegne dei documenti: una campagna per modello, lo stato si legge dai documenti (DOC-4)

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

## 2026-11-20 — Le regole di ogni ordine sono un profilo per ordine con la norma accanto (ORD-3)

**Decisione.** `packages/domain/src/school-level-rules.ts` tiene un profilo per ognuno dei sette
ordini (`LEGAL_SCHOOL_LEVEL_RULES`): anni e anno finale, valutazione (nessuna, giudizi, decimi) con
la scala, comportamento, esito dell'ultimo anno, anni del credito, sospensione del giudizio, quota di
frequenza, ore di educazione civica e di orientamento, anni della certificazione delle competenze,
studenti per accompagnatore. Ogni valore ha la sua norma (`schoolLevelRuleSources`) e `toVerify`
dove viene da fonti secondarie (ORD-30). La scuola cambia solo sette valori
(`SCHOOL_LEVEL_CHANGEABLE`: scale dei giudizi e del comportamento, sufficienza, debiti, ore,
accompagnatori), e solo dove l'ordine li ha, mai sotto il minimo di legge delle ore. Le regole di
una classe si leggono in tre strati: legge, poi i valori di oggi della riga `schools` (restano il
predefinito della scuola, solo dove l'ordine ha quel valore), poi la riga di `school_level_rules`
di quell'ordine. Nell'API la funzione sola è `classRulesOf()` (`apps/api/src/level-rules/level-rules.ts`).

**Perché.** Un comprensivo ha bisogno di valori diversi per la primaria e per la media senza rompere
le scuole che ci sono già: con i valori di `schools` come strato di mezzo una superiore che non
cambia nulla legge esattamente le regole di oggi. La tabella è un parametro, non un atto: una riga
per scuola e ordine riscritta dalla presidenza, ogni cambio in `audit_log`, nessuna cancellazione
(le colonne vuote tornano al predefinito). Una tabella a parte invece di colonne nuove in `schools`
perché i valori sono per ordine; i gruppi di `criteria.ts` restano come sono.

**Da verificare (ORD-30).** Tutti i valori di CPIA e adulti (anni, valutazione, nessun voto di
comportamento, quota del 70% dalle Linee guida del DI 12/3/2015, credito degli adulti, ore di
educazione civica, certificazione nel primo livello); gli accompagnatori dell'infanzia (CM 291/1992,
più bassi per i piccoli); la scala «Livello raggiunto / non raggiunto» dell'alfabetizzazione; il
massimo di 3 materie con debito delle superiori (l'OM 92/2007 lo lascia al collegio: è la scelta
consueta e il predefinito di `schools`, non un numero di legge).

## 2026-11-21 — I giudizi delle prove di ogni giorno in una tabella a parte (ORD-8)

**Decisione.** Un giudizio di una prova («Distinto») è una riga di `grade_judgements` (`gjd_`),
non un voto di `grades` con il numero vuoto. Ha il giudizio, il suo posto nella scala (`rank`, 1 il
migliore) e la lunghezza della scala di quel giorno (`scale_size`). Come si valutano le prove lo
dicono le regole dell'ordine (ORD-3): `dailyEvaluation` (giudizi o decimi), `dailyJudgementScale`
(la scala dell'ordine o una lista della scuola; all'inizio i sei giudizi della primaria) e
`familyDailyJudgements` (la famiglia vede tutti i giudizi, quelli che il docente rende visibili,
nessuno). In una classe una sola forma: dove le prove hanno i giudizi `POST grades` risponde
`grades_not_for_this_class`, dove hanno i decimi `POST judgements` risponde
`judgements_not_for_this_class`. Con i giudizi non c'è media (`averageOfMarks` dà `null`): si
mostrano l'ultimo giudizio e se è migliore o peggiore del precedente.

**Perché.** `grades.value` è obbligatorio e lo leggono le medie della statistica, del rischio di
abbandono, dello scrutinio e delle proposte di voto: togliere l'obbligo avrebbe cambiato il tipo di
`value` nell'API pubblica (`number` → `number | null`) e chiesto un controllo in ogni media. Una
tabella a parte lascia tutto com'è e rende impossibile, per costruzione, una media dei giudizi.
Il posto nella scala tiene l'andamento leggibile anche se la scuola cambia la scala più tardi.

**Da verificare (ORD-30).** Che cosa la famiglia deve o può vedere della valutazione in itinere
secondo l'OM 3/2025 (il predefinito è `chosen`, come i voti di oggi).

## 2026-11-21 — Integrazione: i giudizi seguono le regole dei voti, il dialogo tiene il FocusScope

Dall'integrazione in `integrate-security` dei rami di accessibilità, documenti e ordini.

**Giudizi (ORD-8 con SEC-7).** Un giudizio di una prova è un atto del docente come un voto: si scrive con
`requireClassRegisterWrite` (chi ha la cattedra o la supplenza del giorno, o la presidenza) e lo annulla chi
l'ha dato o chi `mayAnnulOthersActs` ammette (la presidenza, l'ufficio a cui la scuola lo permette). Il ramo
ORD-8, nato prima di SEC-7, lasciava scrivere e annullare anche alla segreteria.

**Dialoghi (A11Y-5 con A11Y-10).** `Dialog` di `packages/ui` tiene `FocusScope contain` di React Aria, che
già tiene il Tab nel dialogo più interno e salta le parti nascoste; il giro del Tab fatto a mano del ramo
A11Y-10 non è stato ripreso. Il modulo delle persone tiene l'invito di SEC-2 (nessun campo password) e
segna sul campo il codice fiscale rifiutato (A11Y-8).

**Migrazioni.** Dopo quelle di sicurezza (0290-0301): accessibilità 0302-0304, documenti 0305-0308 (la 0305
apre ancora con `ALTER TYPE document_kind ADD VALUE`), ordini 0309-0312. Le istantanee sono rifatte sopra
lo schema unito, con la catena dei `prevId`; `drizzle-kit generate` non trova differenze.

## 2026-11-21 — «Lezioni»: uno strumento per creare le lezioni a slide come in arthistory

**Decisione dell'umano (21/11): uno strumento per creare le lezioni a slide come in arthistory.** arthistory è
il progetto personale di un docente di storia dell'arte: lezioni a slide con il gobbo (il testo di studio e le
note private del docente), il passo dichiarato slide per slide, la Regia e la proiezione in due finestre, un
validatore che fa da cancello agli agenti. Piano: `docs/plans/2026-11-21-lezioni.md`, schede LEZ-1 … LEZ-41.

**Come, dopo una revisione del primo disegno.**

- **Dentro il registro prima** (decisione 2026-11-21 sugli strumenti): l'importazione da arthistory e il Drive
  sono del modo da solo, o un caricamento una volta sola nell'archivio; non sono la base della prima fase.
- **Un archivio solo**: una presentazione è un genere (`lesson_deck`) dell'archivio del docente di TOOL-48, non
  una seconda serie di tabelle (confermato: voce «Il cassetto del docente» del 21/11). Niente prefissi nuovi degli id finché non c'è una tabella
  nuova.
- **Il registro è l'atto**: niente tabella delle sessioni né diario (finirebbe per tenere nomi di studenti);
  argomento e compiti li scrivono le rotte di sempre dopo la conferma del docente, e si salva la versione usata.
  Il programma svolto resta DOC-8, il piano di lavoro DOC-9.
- **Un pacchetto puro** packages/lesson-deck (L0, come `packages/test-paper`): modello, proiezione che toglie le
  note, controlli come dati in tre strati (preset, scuola, docente: consigli, mai blocchi del salvataggio),
  forma canonica senza hash (l'impronta la calcola l'API), unione per id di slide che non toglie mai
  un'immagine scelta dal docente.
- **Un solo percorso nei due modi**: la Regia manda alla proiezione slide già proiettate.
- **Diritto d'autore**: licenza e base legale separate; le immagini art. 70-bis l. 633/1941 solo dentro il
  registro, mai in un sito statico, alle famiglie un segnaposto; i crediti in una pagina in fondo, non sul muro.
- **Accessibilità**: carattere minimo proiettato, scorciatoie solo con il fuoco nella Regia e spegnibili
  (2.1.4), lo sforamento del tempo anche a parole.

**Perché.** arthistory funziona in classe per un docente; il registro deve servire ogni scuola e ogni materia
senza scelte fisse nel codice (AGENTS.md §7) e senza un secondo registro accanto al primo.

**Alternative scartate.** Tabelle proprie per presentazioni, posti nel programma e sessioni (doppioni di
TOOL-48, DOC-8 e DOC-9); l'impronta calcolata dal client; un tipo unico per licenza e origine; cinque preset per
ogni ordine inventati senza i loro docenti; l'AI nella prima fase. Restano aperte le domande LEZ-20 … LEZ-32.

## 2026-11-21 — Il cassetto del docente: prove, lezioni, appunti e mappe in un archivio solo; i giochi messi da parte

**Decisione dell'umano (21/11), rispondendo a LEZ-21.** «sì, nello stesso cassetto, ma possono fare anche
appunti, mappe etc». L'archivio delle prove di TOOL-48 diventa **il cassetto del docente**: un archivio solo per
docente e per scuola, con più generi. Conferma la voce precedente («Lezioni», «Un archivio solo»).

**Perché.** Prove, presentazioni, appunti e mappe chiedono le stesse cose: versioni solo in aggiunta, ritiro
con motivo, conflitto di versione senza sovrascrittura, lettura solo dell'autore. Una serie di tabelle per genere
copierebbe tutto, con il rischio che una copia resti indietro (un genere senza ritiro, un altro senza conflitto).
Il docente cerca il suo lavoro in un posto solo.

**Come.**

- **Un cassetto per docente e per scuola**: `school_id` e RLS come ogni tabella con dati di scuola; per iniziale lo
  legge solo l'autore (la condivisione con i colleghi è LEZ-29); studenti e famiglie mai.
- **Generi**, un enumerato solo in aggiunta (regola 5: si aggiungono in fondo, non si rinominano; i client
  tollerano valori sconosciuti): `test_paper` («Verifica», TOOL-48), `lesson_deck` («Lezioni», LEZ-6), `note`
  (gli appunti del docente per preparare una lezione o dopo, TOOL-56), `concept_map` (la mappa dei concetti, da
  sola o dentro una lezione, LEZ-40). Altri generi più avanti, sempre in fondo (anche i giochi, se un giorno si
  decide di farli).
- **Le stesse regole per ogni genere**: versioni solo in aggiunta con autore e data, ritiro con motivo (mai
  cancellazione), codice di errore stabile per il conflitto di versione, `audit_log` per ogni scrittura. Il
  contenuto di una versione si valida con lo zod del suo genere.

**Confine: niente appunti sugli studenti.** Gli appunti del cassetto sono appunti di didattica (che cosa spiegare,
che cosa è andato, che cosa cambiare), non appunti su uno studente. Un appunto che nomina uno studente (com'è
andato, che cosa ha detto, che cosa gli serve) è un dato personale di un minore, a volte particolare (salute,
BES/DSA: `docs/rules/privacy-ai.md`, «Dati particolari» in tabelle separate, con accesso ristretto e audit), con
una sua conservazione (`docs/data-model.md`). Il «taccuino» di arthistory è proprio questo, e resta fuori dal
cassetto. Il genere `note` non ha un campo per uno studente e mostra un avviso; dove vanno gli appunti sugli
studenti e con quali regole lo propone TOOL-57 (umano).

**I giochi di ripasso messi da parte.** Decisione dell'umano (21/11): «i giochi di ripasso mettiamo a parte, non
credo sia così interessante». I giochi non sono un genere del cassetto; le schede TOOL-33, TOOL-34, LEZ-34 e LEZ-37
restano, con la riga «Messa da parte dall'umano il 21/11/2026», in fondo all'indice di `docs/gaps.md`.

**Conseguenze sulle schede.** TOOL-48 diventa «il cassetto del docente» con i generi; LEZ-21 è chiusa; LEZ-6, LEZ-7,
LEZ-12 e il piano `docs/plans/2026-11-21-lezioni.md` dicono che le presentazioni si salvano nel cassetto; LEZ-40
fa della mappa un genere suo (`concept_map`), da sola e dentro una lezione; schede nuove TOOL-56 (gli appunti del
docente, media) e TOOL-57 (appunti sugli studenti: dove e con quali regole, umano); TOOL-33, TOOL-34, LEZ-34 e
LEZ-37 messe da parte.

## 2026-11-22 — «Lezioni» è il nome dello strumento (LEZ-22)

**Decisione dell'umano.** Lo strumento delle lezioni a slide si chiama «Lezioni» nell'interfaccia, nel piano e
nelle schede; il codice resta `lesson_deck` (genere del cassetto) e `lessons` (strumento). Nel registro
«lezione» resta anche l'ora firmata: i testi dicono «le tue lezioni» dove si parla delle presentazioni del
cassetto.

**Alternative scartate.** «Presentazioni», «Spiegazioni».

## 2026-11-22 — arthistory resta viva accanto al registro (LEZ-27)

**Decisione dell'umano.** arthistory resta in uso. I file portano `deckId` e `basedOn` (l'elemento del
cassetto e la versione da cui vengono) e tornano nel registro unendosi slide per slide (LEZ-4, LEZ-6): un file
caricato o aperto in «Scrivi» con un `deckId` del cassetto del docente diventa la versione successiva di
quella lezione; senza, o di un altro docente, una lezione nuova. LEZ-15 legge le bozze di arthistory senza un
ritorno a senso unico.

**Alternative scartate.** Importazione a senso unico con arthistory ritirata dopo il caricamento.

## 2026-11-22 — Le abitudini del docente di arthistory sono regole personali (LEZ-24)

**Decisione dell'umano.** «Prima Firenze», le «incursioni» contemporanee, la lunghezza della narrazione e le
pagine del libro sono regole personali del docente: solo consigli, invisibili agli altri docenti, importate
con le sue bozze (LEZ-16). I preset (`generic`, `storia-arte`) restano senza luoghi, libri adottati né materie
di un indirizzo (LEZ-3, `resolveRules` con lo strato del docente).

## 2026-11-22 — Prima il pacchetto puro e la Regia; il salvataggio nel registro con il cassetto (LEZ-20)

**Decisione dell'umano.** Si comincia da `packages/lesson-deck` e dalla Regia (LEZ-1 … LEZ-5, LEZ-8 … LEZ-10),
che non hanno tabelle; il salvataggio nel registro passa dal cassetto del docente di TOOL-48 (genere
`lesson_deck`, LEZ-6), senza tabelle proprie delle presentazioni. Le lezioni sono un genere del cassetto
(LEZ-21, 21/11); i giochi restano messi da parte (LEZ-34, LEZ-37).

## 2026-11-22 — «Lezioni»: il file v1 (LEZ-1)

**Decisione.** Il file di una presentazione è il JSON della presentazione stessa con `format: 1` in testa
(l'involucro `estia-tool` lo aggiunge lo strumento da solo); chi legge è indulgente dove è sicuro (testi ed
elenchi mancanti vuoti, licenza mancante `unknown`, base mancante `none`), tiene i valori sconosciuti degli
enumerati e toglie le chiavi sconosciute; una slide senza id riceve un id dal titolo (FNV-1a), così lo stesso
file ha sempre gli stessi id e due file senza id della stessa lezione si uniscono per slide. Gli enumerati
sono scritti due volte (pacchetto puro e contracts, che non possono importarsi) e un test li confronta.
`packages/domain` non importa il pacchetto (regola `domain-ignores-lesson-deck`).

## 2026-11-22 — «Lezioni»: che cosa esce dalla Regia (LEZ-2)

**Decisione.** La proiezione è un tipo a sé, non la presentazione con dei campi vuoti: chi la riceve non ha
mai le chiavi delle note, e lo zod stretto lo controlla. Un valore sconosciuto della licenza si legge come
`unknown` e della base come `none`, quindi esce solo sul muro. Sul muro con la didascalia rinviata va via
anche la fonte (può dire l'autore); il testo alternativo resta vuoto finché la Regia non la mostra. Le pause
(con la risposta) e le risorse restano nella proiezione: la Regia sceglie quando mostrare la risposta, LEZ-19
potrà toglierla agli studenti se serve.

## 2026-11-22 — «Lezioni»: come si uniscono due versioni (LEZ-4)

**Decisione.** Si unisce per id di slide e campo per campo, con le note divise per riquadro (testo di studio,
regia, parlato, domande, date, approfondimenti, collegamenti, pagine). Un conflitto non ferma mai l'unione:
`mergeDecks` restituisce sempre una presentazione intera con la scelta prudente applicata (il testo del
docente, `mine`; per le immagini del docente le immagini delle due parti; una slide tolta da una parte e
cambiata dall'altra resta) e l'elenco dei conflitti da chiedere; le risposte si ripassano per id. «Tutti e due
nella regia» per un testo tiene il mio e mette quello dell'altra parte nella regia della slide, che il docente
legge in Regia; per gli elenchi li unisce; per i campi che non sono testo (mossa, minuti, scheda, pausa,
gioco) e per i campi della presentazione non c'è. L'identità di un'immagine è `source|ref`. L'ordine segue la
parte che ha spostato le slide. Il caso «una parte ha tolto un'immagine del docente» vale anche quando l'ha
tolta il docente stesso dalla sua parte: chi salva risponde «mio» e l'immagine va via, ma mai senza una
domanda. Limite noto: se le immagini vengono da una parte e il gioco dall'altra, gli indici del gioco possono
puntare a un'altra immagine (la proiezione li porta a `null` fuori misura); se serve, LEZ-3 lo segnala come
controllo.

## 2026-11-22 — «Lezioni»: la Regia decide, il muro chiede (LEZ-5)

**Decisione.** Lo stato della lezione in aula sta nella Regia e cambia solo con `reducePresenter`; la
proiezione manda richieste che diventano proposte e non cambia mai la sua vista da sola, così le frecce sul
muro funzionano anche col fuoco sulla finestra sbagliata senza due fonti di verità. L'indice conta le slide
non nascoste (quelle della presentazione proiettata, che non ha le nascoste) e lo stato porta anche `slideId`,
così una modifica in diretta non fa saltare la classe a un'altra slide. Nero e corpo sono dell'aula e restano
al cambio di slide; zoom e gioco no. I nomi dei messaggi sono in inglese nel codice (`ask`, `present`, `go`,
`scale`, `zoom`, `reveal`, `close`); «scopri tutto» e il voto restano comandi della Regia, non richieste del
muro, come chiede la scheda. Il racconto con la voce e la risorsa proiettata di arthistory restano fuori (fasi
successive).

## 2026-11-22 — «Lezioni»: i controlli sono consigli, in tre strati (LEZ-3)

**Decisione.** I controlli di arthistory, che lì erano errori fissi nel codice per un docente, nel registro
sono dati e consigli con un codice stabile; solo la base legale e la licenza delle immagini e un file rotto
fermano la pubblicazione agli studenti, e nessuno strato li spegne. Gli strati sono preset, scuola (LEZ-39) e
docente, come propone LEZ-23 (in attesa della scelta dell'umano, il codice segue la proposta: un eventuale
strato del dipartimento si aggiunge fra scuola e docente con la stessa forma di `SchoolRulesLayer`). Il
docente può solo allargare: spegnere un consiglio, alzare un tetto, abbassare un minimo, non chiedere più
ordine o conteggi delle sezioni; non riaccende ciò che la scuola ha spento. Le abitudini del docente di
arthistory (prima Firenze, incursioni, lunghezza della narrazione, pagine del libro) sono regole personali,
solo consigli, invisibili agli altri (decisione LEZ-24 del 22/11) e arrivano con l'importazione delle bozze
(LEZ-16); i preset escono vuoti di luoghi, libri e materie di un indirizzo. Fuori dalla prima versione, perché
euristiche sul testo e legate a un docente: la «voce da manuale» di arthistory (imperativi, istruzioni d'aula,
accenti con l'apostrofo, misure in lettere) e lo schema per artista con le opere in ordine di data; restano
possibili come codici nuovi. La serie delle mosse passive generalizza i «tre espongo di fila» di arthistory a
tutte le mosse passive.

## 2026-11-22 — «Lezioni»: check-deck, il cancello degli agenti (LEZ-14)

**Decisione.** Il controllo deterministico dei file è `check-deck` in `apps/lezioni`, sopra `checkFile` del
pacchetto puro: ERRORE solo per ciò che ferma la pubblicazione (file rotto, base legale e licenza delle
immagini), AVVISO per i consigli, uscita 1 solo sugli ERRORE, così un modello debole scrive una lezione meno
brillante ma non formalmente sbagliata e non è spinto a riscrivere per togliere un consiglio. Ogni riga porta
la riga del file, perché un modello piccolo corregge meglio un punto preciso. Gli agenti non caricano e non
fanno commit: il file lo carica il docente (unione per `deckId` e `basedOn`). `apps/lezioni` nasce prima di
LEZ-7 come pacchetto minimo, per tenere lo script dove la scheda lo vuole.

## 2026-11-23 — «Lezioni»: la tela e la pausa sul muro (LEZ-8)

**Decisione.** Una sola tela di 1280×720 per muro, Regia ed editor, scalata con una trasformazione; i minimi
sono di tela e valori iniziali (22 e 34), passati come parametro perché li possa scegliere la scuola; sotto il
minimo non si scende mai, si avvisa. Il muro riceve la proiezione con i soli campi proiettati delle schede. La
pausa ha tre fasi nello stato della Regia e il muro non può svelarla; un tasto D della Regia (LEZ-10) la fa
girare (P apre la proiezione, come in arthistory).

## 2026-11-23 — «Lezioni»: i tasti della Regia (LEZ-9 e LEZ-10)

**Decisione.** I tasti della Regia sono quelli di arthistory (P apre la proiezione, S Solo slide, V
Testo/Parlato, I zoom, B nero), più D per la pausa e ? per l'elenco; agiscono solo col fuoco sulla Regia e
quelli di un carattere si spengono (2.1.4). A−/A+ è dell'aula, non della slide: salvato nel browser per il
nome dell'aula.

## 2026-11-23 — «Lezioni»: il file dell'editor (LEZ-11)

**Decisione.** L'editor salva la presentazione nella busta degli strumenti (`estia-tool`, strumento `lessons`)
come gli altri strumenti, e chi legge (editor, Regia) accetta anche la presentazione da sola, che resta il
formato per gli agenti e per arthistory. Ogni campo dell'editor ha per id il percorso del file che `checkDeck`
scrive in `field`: un controllo nuovo prende il suo id da `fieldId`, così ogni voce di «Da sistemare» porta al
suo campo (un test lo controlla).

## 2026-11-23 — «Lezioni»: la stampa (LEZ-13)

**Decisione.** Dispensa, scaletta e foglio sono una funzione pura del pacchetto e una pagina dello strumento,
con tutto nell'indirizzo; le slide si contano fra quelle mostrate, come la Regia; la dispensa è la proiezione
per gli studenti più il testo di studio, quindi mai note private né pagine e mai un'immagine senza licenza o
base; il foglio delle risposte ha solo i numeri della Regia, le domande stanno sulla lavagna (telefoni vietati
in classe).

## 2026-11-22 — Il cassetto del docente: letto solo dall'autore anche nel database (TOOL-48)

**Decisione.** Il cassetto (decisione «Il cassetto del docente» del 21/11) ha, oltre alla policy della scuola,
una policy RLS **restrittiva** sull'utente della transazione (`app.user_id`, impostato da `asDrawerOwner()`
del servizio): un docente non legge il cassetto di un collega neppure se una query dimentica il filtro. Senza
l'utente il cassetto è vuoto. Le rotte sono solo per chi insegna (`teaching`); l'elemento di un collega
risponde come uno inesistente (404). Un salvataggio su una versione vecchia è rifiutato con `409
drawer_version_conflict` (niente sovrascrittura, l'unione la fa il client, come LEZ-27); lo stesso contenuto
dell'ultima versione non fa una versione nuova (impronta del server su JSON canonico). Data come prova di una
verifica (PRV-1), una versione diventa un allegato della verifica **senza gli elaborati corretti e senza l'id
del cassetto**: dopo il rilascio la classe legge la prova, non il lavoro di correzione del docente. Il file di
«Verifica» passa alla versione 3 con `drawer: { itemId, basedOn }`. I generi senza schema (`lesson_deck`,
`note`, `concept_map`) esistono nell'enumerato ma non si salvano finché la loro scheda non porta lo zod.

**Perché.** Una prova prima di essere data non deve uscire (PRV-1); la regola d'oro 1 vale anche fra colleghi
della stessa scuola. Il controllo nell'API da solo dipende da ogni query scritta bene.

**Alternative scartate.** Filtrare solo nell'API (una query sbagliata mostra il cassetto di un collega);
cambiare `withTenant()` per tutti i moduli (ridisegno non chiesto); un `PATCH` (il registro usa `POST` per le
azioni); importare `packages/test-paper` nell'API (resterebbe fuori dall'immagine Docker dell'API).

**Da decidere con l'umano.** Gli elaborati anonimi («Elaborato 3») restano nelle versioni del cassetto come
nel file di «Verifica»: tenerli o toglierli al salvataggio (TOOL-57 tocca il confine).

## 2026-11-22 — Le presentazioni nel cassetto: agganci per genere e unione sul server (LEZ-6)

**Decisione.** Il cassetto di TOOL-48 resta uno: un genere può aggiungere agganci (che cosa si salva,
l'impronta, la versione del formato, l'unione). Per `lesson_deck` la versione tiene la presentazione senza
`deckId` e `basedOn`, l'impronta è lo sha256 della forma canonica di LEZ-4, e un salvataggio o un file partito
da una versione vecchia si unisce **sul server** per slide e campo: senza conflitti si salva l'unione e lo si
dice (`mergedWith`), con conflitti il codice stabile `drawer_version_conflict` porta l'elenco dei campi
(`conflicts`). Un'immagine scelta dal docente non si perde mai in un'unione: toglierla è un conflitto.

**Perché.** I file arrivano anche da agenti e dal lavoro fuori linea: in arthistory un conflitto si risolveva
solo forzando e il 21/09 un'immagine scelta in linea è andata persa. Unire sul server dà lo stesso risultato a
ogni client e lascia al docente solo le scelte vere.

**Alternative scartate.** Tabelle proprie delle presentazioni (decisione del 21/11: un solo cassetto); unire
solo nel client (ogni client dovrebbe rifarlo, e un file caricato non ha un client); un codice di errore nuovo
per il conflitto con campi (il codice dell'archivio resta, i campi si aggiungono).

**All’integrazione (23/11).** I due sostituti di LEZ-6 non ci sono più: il contenuto si legge con
`LessonDeckSchema` di LEZ-1 (`LessonDeckFileSchema` ne è l’alias), l’impronta è lo sha256 di `canonicalJson` e
l’unione è `mergeDecks` di `packages/lesson-deck`, le stesse funzioni dello strumento; il 409 porta anche `id`
e `reason` di ogni conflitto (campi in aggiunta).

## 2026-11-22 — «Verifica» dentro il registro: il cassetto è il salvataggio, il browser solo una rete (TOOL-49)

**Decisione.** Dentro il registro «Verifica» salva solo nel cassetto del docente: niente Drive e niente «Salva
su file», «Scarica» è un'esportazione. Ogni «Salva» è una versione; una versione più nuova salvata nel
frattempo non si sovrascrive mai e il docente sceglie tra riaprire l'ultima e salvare come prova nuova (le
prove non si uniscono campo per campo, a differenza delle presentazioni di LEZ-6). Il lavoro aperto e il file
scaricato portano `drawer: { itemId, basedOn }`, la versione salvata no: un file torna alla sua prova con il
controllo del conflitto, e lo stesso lavoro salvato due volte non fa versioni. La copia del browser protegge
solo le modifiche non ancora salvate (un segno del lavoro salvato le distingue). Da solo lo strumento non
cambia. L'elenco è un componente con la sorgente fuori (`PaperList`), lo stesso che TOOL-18 userà con
l'archivio del browser.

## 2026-11-23 — L'API usa `packages/lesson-deck` compilato; il conflitto si sceglie nello strumento (integrazione LEZ-6, LEZ-7)

**Decisione.** Il cassetto (LEZ-6) unisce le presentazioni con `mergeDecks` e calcola l'impronta con
`canonicalJson` del pacchetto puro, non con una copia: impronta e unione sono le stesse nel browser e sul
server. Il pacchetto resta sorgente per gli strumenti (condizione `import`) e ha una build CommonJS in `dist/`
per l'API (condizione `require`, un `package.json` in `dist/` con `"type": "commonjs"`), copiata nell'immagine Docker
dell'API. Dentro il registro (LEZ-7) «Salva» fa una versione; con una versione più nuova nel frattempo l'API
unisce da sola se può (`mergedWith`) e la pagina prende l'unione; se lo stesso campo è cambiato dalle due
parti l'API non scrive niente (409) e lo strumento rilegge la versione di partenza e l'ultima, chiede campo
per campo (mio, l'altro, tutti e due nella regia, con la scelta prudente già segnata) e salva l'unione scelta
sull'ultima. Il client generato non porta i campi in più del 409: lo strumento non ne ha bisogno.

**Perché.** Una sola regola dell'unione (LEZ-4) per chi salva dal browser, per un file di un agente e per
arthistory; il docente sceglie solo i campi davvero in conflitto.

**Alternative scartate.** Tenere `deck-merge.ts` nell'API accanto al pacchetto (due regole che si separano);
far leggere all'API il sorgente TypeScript (Node non toglie i tipi sotto `node_modules`); mandare le scelte
all'API (una rotta in più per una cosa che il client fa con le stesse funzioni).

**Scelta fuori scheda.** L'elenco «Le tue lezioni» è in `apps/lezioni`, con gli stessi gesti di quello di
«Verifica», non ancora un componente comune in `packages/ui` come chiedeva la scheda: spostarlo vuol dire
toccare anche «Verifica» (scheda TOOL-62).

## 2026-11-24 — Uscita anticipata della classe: senza il visto della famiglia il minorenne non esce (SUB-10)

Regola dell'umano, dal caso vero della scuola: manca un docente e la presidenza, invece del supplente,
fa uscire prima la classe; l'avviso va alle famiglie con la presa visione.

**Decisione.** Un minorenne esce con la classe solo se un genitore ha preso visione di quell'avviso, nel
registro o su carta (il docente registra il «visto sul diario»). Senza visto resta a scuola, vigilato. Il
maggiorenne esce. Valgono anche un'uscita già chiesta dalla famiglia per quel giorno e un permesso
permanente, se l'ora è quella della classe o prima. Non conta il genitore escluso da un giudice, non conta
la presa visione dello studente stesso. Conta solo l'avviso ancora in piedi: ogni nuova uscita del
giorno manda un nuovo avviso e ritira i precedenti, quindi il nuovo avviso chiede un nuovo visto (anche se
l'ora non cambia) e il visto sul diario si registra sull'uscita che porta quell'avviso; la presa visione di
un avviso ritirato non conta. Una richiesta della famiglia conta finché non è rifiutata (anche in attesa:
la famiglia l'ha chiesta, e il registro la accoglie quando si registra l'uscita), purché chi l'ha fatta
possa ancora agire per il ragazzo. Gli assenti del giorno e chi è già uscito con la sua uscita non sono
contati fra chi resta a scuola. L'entrata posticipata non cambia nulla. È un parametro della scuola (gruppo
`CLASS_EXIT_CLEARANCE`): visto chiesto (all'inizio sì), dove (registro, diario o tutti e due, all'inizio
tutti e due), e l'uscita del singolo minorenne senza visto, all'ora della classe o dopo, rifiutata con
`exit_clearance_missing` (all'inizio) o registrata con un avviso. Chi tiene il registro della classe quel
giorno vede solo l'esito per studente e come è stato dato, non le prese visione degli altri avvisi.

**Perché.** La vigilanza sui minori resta della scuola finché la famiglia non sa: il docente dell'ultima
ora deve sapere chi può uscire senza chiedere alla presidenza.

**Alternative scartate.** Contare la presa visione del ragazzo (non è la famiglia); contare le firme
«sul foglio» delle circolari di HYB-3 (sono della segreteria, su un altro atto); far valere un visto
dato per un'ora più tarda (la famiglia sapeva un'altra ora); bloccare l'uscita anche prima dell'ora della
classe (è un'uscita normale, con le sue regole).

**Rilettura (24/11, SUB-10).** Due punti della revisione non sono cambiati. L'uscita del singolo prima
dell'ora della classe resta un'uscita normale (punto 5 della scheda): l'ora è parte dell'atto firmato da chi
registra, nel `audit_log`, come per ogni uscita. Un'uscita «su richiesta del genitore» registrata dal docente
resta della famiglia: è il modo in cui il registro scrive che il genitore è venuto o ha chiamato, il genitore
deve essere dello studente e non escluso (`authoriser()`), e chi registra ne risponde, come per il visto sul
diario.
