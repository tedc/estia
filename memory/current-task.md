# Compito in corso

> Stato vivo: si sovrascrive a fine sessione (`/handoff`). Solo lo stato attuale, la storia sta
> in `docs/devlog.md`.
> Aggiornato: 2026-11-21 (integrazione di sicurezza, accessibilità, strumenti P0, documenti e ordini sul ramo `integrate-security`)

## Dove siamo

**SUB-10 (24/11, ramo card/sub-10, da integrare):** uscita anticipata della classe, il minorenne esce
solo con il visto della famiglia (registro o diario); migrazioni 0315-0316 dopo la 0314 del cassetto.
Revisione corretta (visto dell'avviso in piedi, richieste rifiutate o di esclusi, assenti e già usciti a parte).
Prossima azione: l'umano rivede il ramo e lo porta in `main` (migrazioni da applicare al database di
sviluppo); poi l'e2e della webapp e, se serve, il foglio stampabile per i collaboratori (`docs/tasks/SUB-10.md`).

**Integrazione del 21/11 (ramo `integrate-security`, non ancora in `main`):** sicurezza SEC-1..15,
SEC-17, SEC-20 (migrazioni 0290-0301), accessibilità A11Y-1..16 e A11Y-18 con TOOL-3 (0302-0304),
TOOL-16 e TOOL-17, documenti DOC-2, DOC-3, DOC-4 (0305-0308), ordini ORD-3 e ORD-8 (0309-0312). Check
con `TURBO_FORCE=true` verde su `registro_test_integrate`, `pnpm build` verde, e2e della web e degli
strumenti nel diario; revisione avversaria fatta il 21/11 sera (due correzioni, `main` riunito: il ramo
va in `main` con un fast-forward). Prossima azione: l'umano rivede il ramo e lo porta in `main` (con le migrazioni
da applicare al database di sviluppo); poi SEC-16, SEC-18, SEC-19, A11Y-17, A11Y-20..22, TOOL-48..52.
Da decidere all'umano: la scala del tabellone come parametro della scuola (A11Y-9), l'indirizzo della
procedura AgID (A11Y-21), SEC-24 e SEC-25.

**Strumenti separati (20/11):** TOOL-0, TOOL-4, TOOL-2 e TOOL-1 sono in `main` (migrazione 0289,
applicata su sviluppo). Una regola per chi collega uno strumento: `SCOPE_CAPABILITY`. Check completo
con il database verde, e2e headless dei tre strumenti verdi (Orario e Supplenze anche collegati).
Prossima azione: TOOL-3 (pagina «Strumenti»), poi le decisioni dell'umano TOOL-6, TOOL-7, TOOL-8.

**Identità Estia (19/11):** nome scelto dall'umano. Prima proposta terracotta/avorio
**rifiutata per colori e tipografia**. Studio 02 «contemporanea ma non elettrica»: colori e
Helvetica Neue piacciono; l'umano chiede azzurro meno neutro, pittogramma più spinto e payoff.
Studio 03 in `docs/design/estia.html`: fiordaliso #496FA6, nebbia azzurra, font invariato;
**«e» rifiutata perché ricorda l'euro**: l'umano preferiva il pittogramma precedente ma non ne era
del tutto convinto. **20/11:** ripristinato il payoff preferito **«La scuola, insieme.»**;
«La scuola è di tutti.» tolto dalla tavola. L'omino sembra una «I» nella cupola: originale
`docs/design/estia-mark.svg` conservato, affiancato a `docs/design/estia-mark-person.svg` con
testa e spalle al posto dell'asta verticale. Arco, colori e font invariati. Segno da scegliere;
la precedente variante più spessa resta in `docs/design/estia-mark-threshold.svg`, fuori dal confronto.
Su richiesta successiva aggiunta **C, comunità** in `docs/design/estia-mark-community.svg`:
tre persone attorno a uno spazio comune, nessuna cupola. A/B/C affiancate nella tavola.
Stato in `docs/brand.md`. **Solo anteprima:** login,
shell e PWA contengono ancora il marchio terracotta, da non estendere; UI istituzionale invariata.
Ultimo `pnpm check` verde il 20/11 (9 task dalla cache, script 48 test eseguiti), web 61 test.
Prossima azione: scegliere fra le tre proposte prima di applicare il marchio al prodotto. INF-3 resta
aperta per revisione, testi backend e verifica nome/marchio/dominio. Nessuna rinomina tecnica
o sostituzione globale di «registro». Nessuna build (flusso dev).

**Minisito (20/11):** `site/index.html`, progetto, funzioni, sviluppo e domande: cinque pagine
statiche autonome, nessun account o tracker, contenuti prudenti su integrazioni e stato di
sviluppo. Marchio originale provvisorio, Helvetica Neue, fiordaliso e payoff preferito.
`pnpm site:check` nel check globale, 34 nuovi test; workflow `.github/workflows/pages.yml`
pubblica solo `site/`, niente build/installazioni. Guida `docs/site.md`. Browser Chromium su
5 pagine e tavola a 1440/900/390/320 px, tastiera e navigazione sotto `/registro/` verdi, axe
0 violazioni e 0 incomplete. Nessun push/deploy: remote assente, serve repository e Pages
abilitato dall'umano. Prossimo passo: revisione visiva/testi, scelta segno e prima pubblicazione.

**Integrazione del 20/11 (ORD-1, ORD-2, DOC-1, SUB-9):** in `main` i modelli di documento della
scuola (DOC-1, `apps/api/src/document-templates/`, migrazioni 0284-0285), gli ordini di scuola come
dati su classi e plessi (ORD-2, `packages/domain/src/school-levels.ts`, migrazione 0286 non solo
additiva, approvata dall'umano; decisione ORD-1 in `docs/decisions.md`) e il foglio delle supplenze
del giorno per i collaboratori scolastici (SUB-9, `apps/api/src/cover-sheet/`, migrazioni 0287-0288).
L'elenco provvisorio degli ordini di DOC-1 è sostituito da `SCHOOL_LEVELS` (stesse chiavi). Migrazioni
applicate al database di test e a quello di sviluppo. Il check ora non riusa più i risultati dei test
con il database presi da esecuzioni senza (`turbo.json`: `.env` e `TEST_*` nella chiave della cache);
per un controllo sicuro `TURBO_FORCE=true pnpm check`. Restano: DOC-27 (cambiare nome e ambito di un
modello in uso), il punto 6 di SUB-9 dentro TOOL-2, ORD-4/7/20/26 per i seguiti di ORD-2.

Registro core completo nell'API e nella webapp (registro di classe, voti, presenze, agenda,
comunicazioni, colloqui, orario, scrutini, PEI/PDP/PFI, famiglie, moduli, uscite, segreteria alunni,
organi e delibere, protocollo con PEC finta, albo e trasparenza, pagoPA con driver finto, libri,
competenze, notifiche). Personale: sportello, assenze, supplenze dell'ultimo minuto (ore liberate
dalle classi fuori, evento `work_placement`, motivi nel cruscotto), organigramma dell'anno (ORG-1), budget del MOF con la contrattazione (COMP-1, `/segreteria/mof`), nomine del DS accettate dal personale, rendiconto e liquidazione (COMP-2 e COMP-3, `/segreteria/nomine`), fascicolo del personale (PERS-8).
SPID/CIE: lato OIDC provato con un provider finto; SAML e adesione da fare (AUTH-1, AUTH-4).

Stile della web (scelte dell'umano 26-27/10): istituzionale e curato sullo stile di Linear,
Titillium Web, colori del Ministero (`#0066CC`, `#003366`), icone Phosphor, controlli dei form nostri
su React Aria in tutte le schermate (`apps/web/src/components/fields.tsx`; negli e2e `pick`,
`fillDate`, `fillTime` di `apps/web/e2e/fixtures.ts`). Dettagli: `docs/ui-design.md`.

Migrazioni fino a 0288 (0284-0288 del 20/11). Sedute online e resoconti di connessione integrati il 9/11: contratti,
dominio, API `meeting-connections` e UI in `/organi` e `/organi/sedute/[id]` completi. CSV manuale
UTF-8 o UTF-16 con BOM, limiti 400 kB/100000 caratteri, mapping, anteprima invalidata al cambio
input, conferma dell'occorrenza, storico, annullamento e stampa isolata; nessun effetto su
appello/quorum/firme/verbali. La 0283 salva gli stati per convocato in `comparison_snapshot`,
anche ambiguo e senza account: fissi come gli abbinamenti, senza email correnti; solo
`present`/`source` seguono l'appello attuale. Nessun backfill per i report di sviluppo precedenti
(default `[]`, confronto vuoto): annullare/reimportare se serve. Orari al massimo a 6 cifre
frazionarie. 0281-0283 applicate solo allo sviluppo locale `registro`; DB di test dai test.
Client rigenerato e test OpenAPI verdi. Guida `docs/meeting-connections.md`, decisione del 9/11 e
architettura/API/modello dati aggiornati; follow-up FUP-77/78. Verifica browser conclusa il 10/11:
due scenari verdi, incluso il segretario su schermo da telefono (390 x 844), con controlli axe.
Da verificare con scuola/DPO: regolamento telematico, dati minimi,
conservazione, account corretti e report/licenze/policy del tenant.

REG-9 fatta l'8/11, integrata il 9/11: «Nelle mie ore», assenze di uno
studente nelle lezioni della materia del docente, `subjectAbsences` nel dominio, scheda dello
studente con elenco stampabile, ore sul nome nell'appello e nei voti, ore per materia nella pagella,
`subject-absence-settings` (soglia dell'ora persa in parte, pagella), 0279-0280; da verificare con
l'umano: soglia col collegio, sospensioni, ore su carta contate; aperto: famiglie, tabellone dello
scrutinio, statistiche per materia;
HYB-11 fatta l'8/11, integrata il 9/11: registro di classe su carta,
`paper-register-settings` (`lessonSignature` all'inizio `register`, `evacuationRollCall`), foglio
del giorno stampabile nella scheda «Ore», «firmata sul foglio» della segreteria che conta nei
cruscotti, appello di evacuazione salvato con i mancanti e riepilogo in `/statistiche`, 0277-0278;
da verificare con l'umano: valore della firma su carta trascritta, numero minimo di prove, `/oggi`
con la sola carta; aperto: argomento del foglio non trascritto, e2e Playwright;
HYB-10 fatta l'8/11, integrata il 9/11: colloqui e pagella tra carta e
registro, `meeting-report-card-settings` (non `family-act-settings`, già di HYB-5), prenotazione
per conto del genitore, elenco del giorno con firma, «colloquio avvenuto», presa visione della
pagella nel registro e consegna firmata registrata (anche dallo studente maggiorenne), 0275-0276;
da verificare con l'umano: chi conferma la pagella del maggiorenne, «avvenuto» non annullabile;
aperto: il coordinatore non registra la consegna, notifica delle disdette, e2e Playwright;
HYB-9 fatta l'8/11, integrata il 9/11: domande del personale su carta,
la segreteria registra il modulo con la data di consegna, «decisa su carta» con chi ha firmato e la
data, anche per le domande nate nel registro, `submissionChannel`/`decisionChannel` in
`staff-leave-settings`, modulo stampabile, 0273-0274; da verificare con l'umano: numero di
protocollo della decisione su carta, limite alla data di consegna; aperto: annullare una malattia o
uno sciopero registrati da carta per errore (non additivo), stampa di una domanda già presentata;
HYB-8 fatta l'8/11, integrata il 9/11: provvedimenti e note tra carta e
registro, `discipline-paper-settings`, presa visione e «visto» nel registro, lettera con ricevuta,
«consegnato e firmato», ricorso su carta o PEC, «visto sul diario», 0271-0272; da verificare con
l'umano: termine del ricorso dalla comunicazione (REG-8), «visto» solo per le note disciplinari,
il minorenne non conferma per la famiglia; aperto: ricorso dalla webapp della famiglia, schermata
per decidere i ricorsi, promemoria dei provvedimenti senza presa visione;
HYB-7 fatta l'8/11, integrata il 9/11: organi collegiali e scrutini tra
carta e registro, `collegial-signature-settings`, «Sono presente» con un tocco, foglio presenze,
firme di verbali e tabellone nel registro o «firmato su carta», la prima firma chiude il verbale;
presidente solo chi presiede o la presidenza; 0269-0270; da verificare con l'umano: firma con un
tocco o firma qualificata, segretario quando l'organo non ne ha uno; aperto: e2e delle stampe;
HYB-6 fatta l'8/11, integrata il 9/11 sopra PLAN-5: PEI, PDP, PFI e PFP
firmati nel registro o su carta, la scuola sceglie per ciascun piano e quando è «firmato»
(`plan-signature-channel-settings`, accanto a `plan-signature-settings` di PLAN-5), firma su carta
registrata da chi tiene i dati particolari, firme annullabili con motivo, stampa per la firma,
0267-0268 (0267 toglie `student_plan_signatures_unique` per un indice unico parziale più largo);
da verificare con l'umano: una o tutte le firme per un PEI; aperto: componenti del GLO sul foglio;
HYB-5 fatta l'8/11, integrata il 9/11: deleghe al ritiro, permessi
permanenti e uscite anticipate della famiglia nel registro o su carta, la scuola sceglie
(`family-act-settings`), moduli stampabili, `/famiglia/[sid]/permessi`, decisione presa una volta
sola (trigger e righe aggiornate), 0265-0266; da verificare con l'umano: testo dei moduli
stampati, uscita chiesta dallo studente maggiorenne registrata come `guardian_request`; aperto:
notifiche delle richieste, delega scelta dal riquadro delle uscite; HYB-4 fatta l'8/11, integrata il 9/11: giustificazioni dal libretto o
dal registro, la scuola sceglie, scansione dalla finestra «Libretto», modulo stampabile, 0263-0264;
da verificare con l'umano: giustificazione di carta già accettata, maggiorenne che firma da sé il
libretto, giustificazioni dei docenti prima di HYB-4 rimaste `register`; HYB-3 fatta l'8/11,
integrata il 9/11: circolari tra carta e registro,
foglio firme, «firmato sul foglio», adesioni raccolte su carta, 0261-0262; da verificare con
l'umano: adesione su carta dopo la scadenza, nuova dichiarazione su carta dopo quella del registro,
stampa nel browser; HYB-2 fatta l'8/11: moduli e uscite tra carta e registro, tagliandi
registrati dalla segreteria, obbligo di vigilanza degli accompagnatori atteso dall'approvazione,
0259-0260; HYB-1 prima, mattoni comuni dei flussi ibridi carta/registro, nessuna migrazione;
PERS-10, messe a disposizione da un modulo pubblico, 0257-0258; PAG-6, 0255-0256. Da verificare
con l'umano (HYB-2): l'approvazione delle uscite ora aspetta l'impegno degli accompagnatori anche
per le scuole esistenti; due firme al massimo sul tagliando; firmatari solo tra gli utenti con
tutela. Prossime schede dei flussi ibridi: HYB-9…HYB-11, sopra `paper-or-register.ts`,
`apps/api/src/common/paper-records.ts` e `PrintSheet` (ricetta «Rendere ibrido un flusso» in
`docs/contributing.md`). E2e «bozza dell'orario» di `admin.e2e.ts` rosso il 9/11, da guardare.
Ultimo `pnpm check` globale verde il 10/11, con i resoconti e il DB
attivo (9 task riusciti): API 1000 passati + 3 skip opzionali dei provider, DB 287, script 14;
lint e docs:check verdi.
E2e della webapp rilanciati l'8/11 **in dev**, contro API e web già accesi sulla
3101/3100 (`reuseExistingServer`: la build non serve): 60 su 60 con FAM-1 (il registro sul
telefono di `phone.e2e.ts` a volte fallisce per lo scorrimento laterale con la macchina carica:
si rilancia da solo). Il commit rilancia `pnpm check` da solo.

## Prossima azione

**Dopo l'integrazione del 20/11:** gli strumenti a sé TOOL-0…TOOL-4 si stanno costruendo nei
worktree di un altro flusso di lavoro: non toccarli, si integrano quando sono pronti. In corso la
revisione dell'accessibilità (WCAG 2.1 AA); subito dopo la revisione di sicurezza. Prossime schede:
ORD-3 (regole di ogni ordine), ORD-8 (giudizi al posto dei voti), DOC-2, DOC-3, DOC-4 (catalogo delle
fonti, documenti compilati, consegne con scadenza). Negli e2e della webapp, alcune prove di SUB-7 e
SUB-8 in `apps/web/e2e/admin.e2e.ts` dipendono da quelle prima: filtrate con `-g` falliscono, vanno
lanciate con il file intero.

**Strumenti separati (18/11, indicazione dell'umano):** verifica, supplenze e genera orario anche
come strumenti a sé, collegati con l'accesso OAuth di PRV-2 (`docs/plans/2026-11-18-strumenti-separati.md`).
Schede P1 TOOL-1, TOOL-2, TOOL-3. Compositore `tools/verifiche` a c7f2a9e: PRV-2 fatta anche nel
compositore; resta il giro completo dal vivo.

**Sedute online/resoconti:** implementazione e verifica concluse; i due scenari browser di
`apps/web/e2e/meeting-connections.e2e.ts` passano in dev, compreso il flusso del segretario da
telefono. Prima dell'uso reale verificare con scuola/DPO regolamento, conservazione e account;
download e controllo dell'occorrenza restano manuali. Per scelta dell'umano del 10/11 i connettori
automatici restano un TODO differito (FUP-77), aperto a piu fornitori, non solo Meet/Teams, e
configurabile per scuola: nessuna dipendenza dall'istituto dell'autore. Un tenant autorizzato
serve alla verifica dal vivo, non a codice e test simulati. Alias/note sono FUP-78; nessuna di
queste integrazioni e gia disponibile. Per il prossimo compito riprendere
le priorita sotto o una scheda libera in `docs/gaps.md`.

**Regola dell'umano (8/11): niente scelte della scuola fisse nel codice** (`AGENTS.md` §7). Il
cruscotto delle supplenze ora si configura (tipi di ora e criteri in ordine). CONF-1 fatta l'8/11 (chi decide
ferie e permessi, lo cambia solo il dirigente; migrazioni 0143-0144). CONF-2 fatta l'8/11 (soglia
«vicino al limite di assenze» della scuola; migrazioni 0145-0146). CONF-3 fatta l'8/11 (modo
delle notifiche di chi non ha scelto deciso dalla scuola; migrazioni 0147-0148). CONF-4 fatta l'8/11
(chi pubblica le comunicazioni per ambito; migrazioni 0149-0150). CONF-5 fatta l'8/11 (categorie
di nota della scuola; migrazioni 0151-0152). CONF-6 fatta l'8/11 (accompagnatori in più per gli
studenti con disabilità nelle uscite; migrazioni 0153-0154). CONF-7 fatta l'8/11 (giorni di
pubblicazione all'albo per tipo di atto; migrazioni 0155-0156). CONF-8 fatta l'8/11 (registri
delle delibere letti da tutto il personale, mai il GLO; migrazioni 0157-0158). CONF-9 fatta l'8/11
(preavviso di convocazione per tipo di organo; migrazioni 0159-0160). CONF-10 fatta l'8/11
(modello del verbale dello scrutinio e parole degli esiti; migrazioni 0161-0162): le schede CONF
sono chiuse. REG-6 fatta l'8/11 (tipi di verifica che contano scelti dalla scuola, verifiche di
gruppo contate per studente; migrazioni 0163-0164). SUB-6 fatta l'8/11 (anticipi, entrate
posticipate e uscite anticipate nel cruscotto, avviso alle famiglie, si annulla solo la più esterna;
migrazioni 0165-0166; aperti in `docs/tasks/SUB-6.md`). UI-2 fatta l'8/11 (cambio di classe
nella sezione, ⌘K col nome corto «4B», e2e del selettore e dell'organigramma; nessuna migrazione).
ORA-4 fatta l'8/11 (scambio a mano di due ore della stessa classe nella bozza, ore bloccate,
«Rigenera» che le tiene, bozze ferme «in corso» di nuovo in coda; migrazioni 0167-0168; e2e web con
`pnpm --filter @registro/api drafts:once <scuola>`). PRV-1 fatta l'8/11 (prova del compositore allegata alla verifica,
riservata fino a quando il docente la mostra alla classe, scelta della scuola da quando; rilascio
protetto da trigger; migrazioni 0169-0170). PRV-2 fatta l'8/11 (primo passo: strumenti esterni con OAuth 2 + PKCE,
voti proposti confermati dal docente in `/strumenti`, consenso `/collega`; migrazioni 0171-0172;
resta «Manda al registro» in `tools/verifiche`, nel suo repository). REG-3 fatta l'8/11 (chi ha firmato
corregge l'argomento entro i giorni della scuola, versioni precedenti in `lesson_topic_revisions`,
trigger di guardia; migrazioni 0173-0174; aperto: le famiglie vedono solo l'argomento in vigore). PERS-5 fatta l'8/11 (deleghe datate del
dirigente al vicario o ai collaboratori, revoca con motivo, fondamento della decisione salvato e
protocollato «per delega»; migrazioni 0175-0176; punti «Da verificare» in `docs/decisions.md`). PERS-1 fatta l'8/11 (notifica `staff_request` a chi
decide, anche al delegato in vigore, e al richiedente, solo l'id; casella `principalToldOfDelegated`
in Parametri; migrazioni 0177-0178). PERS-2 fatta l'8/11 (allegati alla domanda del personale, riservati al
richiedente e a chi decide, regola condivisa in `apps/api/src/staff-requests/decider.ts`; migrazione 0179; manca
l'e2e web del dialogo «Allegati»). MEE-2 fatta l'8/11 (colloqui generali: `meeting_days`, al più
`blocks_per_teacher` colloqui per figlio e docente, `one_per_teacher`, scelta della scuola in
`/school/meeting-settings`, schermata `/segreteria/colloqui`; migrazioni 0180-0181; aperto: annullare
un pomeriggio in blocco). MEE-3 fatta l'8/11 (colloqui online: `online_url` visto solo dal docente e da chi ha
prenotato; promemoria a chi prenota con `notification_outbox.scheduled_for`, quando lo sceglie la
scuola in `/school/meeting-reminder-settings`; migrazioni 0182-0183). SCR-1 fatta l'8/11 (ricalcolo delle proposte dello scrutinio aperto da chi presiede,
`POST scrutinies/:id/recompute`; la scuola sceglie se le proposte scritte dal docente restano,
`recomputeKeepsEdited`; blocco «Scrutini» in Parametri; migrazioni 0184-0185; manca il rilancio
dell'e2e web del blocco «Scrutini»). SCR-2 fatta l'8/11 (giudizi di religione e dell'attività
alternativa nello scrutinio con la scala della scuola, `POST scrutinies/:id/religion-judgements`;
migrazioni 0186-0187; aperti: giudizio nella pagella e nel PDF, obbligo alla chiusura; «Da
verificare» scala di legge e GDPR art. 9 in `docs/decisions.md`). SCR-3 fatta l'8/11 (tabellone pubblicato alle famiglie,
`POST scrutinies/:id/publish` una volta dopo la chiusura, `GET classes/:id/published-outcomes` solo
esito; la scuola sceglie giudizio sospeso e giorni in `/school/tabellone-settings`; migrazioni
0188-0189; aperti: e2e web del blocco «Tabellone alle famiglie» da rilanciare, nessuna notifica
alla pubblicazione, tabellone dell'anno prima dopo il passaggio di classe; «Da verificare» in
`docs/decisions.md`; l'e2e web del blocco è stato corretto e passa). FAM-1 fatta l'8/11 (lo studente maggiorenne sceglie per voce,
registro e comunicazioni, che cosa vedono i genitori, in `famiglia/[sid]/genitori`; vale l'ultima scelta in
`adult_student_consents`; la scuola decide se farlo scegliere con `adult_students_choose`; migrazioni
0190-0191; aperti: storico delle scelte in web per la segreteria, notifica ai genitori; «Da verificare» in
`docs/decisions.md`). SUB-7 fatta l'8/11 (supplenze ibride: la scuola sceglie registro, foglio o
tutti e due per presa visione e firma dell'ora; «firmato sul foglio» della segreteria, che vede la
voce «Supplenze» senza il cruscotto; scansione del foglio del giorno; migrazioni 0192-0193; aperti:
e2e web di `admin.e2e.ts` da lanciare, notifica che non dice dove firmare, schede per uscite,
permessi e circolari col foglio; «Da verificare» in `docs/decisions.md`). SUB-8 fatta l'8/11 (avviso alle
famiglie quando l'ultima entrata o uscita si annulla, avviso anche da `POST class-events`, chi
anticipa firma la propria materia o come supplente, scelta `anticipationSignature`; migrazioni
0194-0195; aperti: e2e web di `admin.e2e.ts` da rilanciare dopo aver riavviato l'API di sviluppo,
che serviva un `dist` vecchio; «Da verificare» in `docs/decisions.md`). ORA-5 fatta l'8/11 (desiderata
dei docenti dal registro, `/personale/desiderata`, con le regole della scuola nella «Settimana» del
generatore; migrazioni 0196-0197; aperti: e2e web di `teacher.e2e.ts` «desiderata» da lanciare dopo aver riavviato l'API di
sviluppo, nessuna notifica della finestra dei desiderata; «Da
verificare» in `docs/decisions.md`). ORA-6 fatta l'8/11 (lezioni contemporanee fra
classi nel generatore, gruppi della scuola in `timetable_parallel_sets` nel blocco «Lezioni
contemporanee»; migrazioni 0198-0199; aperti: e2e web «lezioni contemporanee» di `admin.e2e.ts` da
lanciare dopo aver riavviato l'API di sviluppo, che sulla 3101 serve un `dist` vecchio; cattedre con
compresenza nei gruppi e articolazioni con ore diverse in `docs/tasks/ORA-6.md`). TT-2 fatta l'8/11 (monte ore
personale dello studente, `student_annual_minutes`, registrato dall'amministrazione con motivo e atto;
limite delle assenze, quota nelle statistiche e rischio calcolati su di esso; motivi e atto obbligatorio
scelti dalla scuola in `/school/personal-minutes-settings`; migrazioni 0200-0201; aperti: e2e web dei
due blocchi, `audit_log` della lettura, «Da verificare» in `docs/decisions.md`). REC-2 fatta l'8/11 (rinuncia
formale al corso di recupero, `recovery_opt_outs`, una per carenza, ritiro con motivo; la famiglia
dichiara con la data di oggi, la segreteria anche su carta con la sua data; studente maggiorenne e
termine scelti dalla scuola in `/school/recovery-opt-out-settings`; migrazioni 0202-0203; aperti:
nessuna notifica, la dichiarazione non ritira dal corso chi è già iscritto, e2e web «regole della
rinuncia» di `admin.e2e.ts` da lanciare dopo aver riavviato l'API di sviluppo (la 3101 non ha
nemmeno le rotte di TT-2), «Da verificare» in
`docs/decisions.md`). PERS-9 fatta l'8/11 (graduatorie d'istituto e convocazioni dei supplenti,
`/segreteria/convocazioni`; regole della scuola in `/school/hiring-settings`; l'accettazione crea
l'account con invito, contratto, protocollo VII.1 e cattedra, e allarga la membership scaduta;
migrazioni 0204-0205; aperti: formato SIDI, precedenze, completamenti, effetti della rinuncia,
e2e web «convocazioni» di `admin.e2e.ts` da lanciare dopo aver riavviato API e worker; «Da
verificare» in `docs/decisions.md`). PERS-11 fatta l'8/11 (certificati di servizio e dichiarazioni dal
fascicolo, `staff_certificates`, PDF informatico con impronta o su carta come sceglie la scuola in
`/school/staff-certificate-settings`; tipo `certificate` dello sportello evaso dalla segreteria;
migrazioni 0206-0208; aperti: l'annullamento non annulla il protocollo, PDF dell'annullato senza
scritta, nessun e2e web, nessuna firma PAdES; «Da verificare» in `docs/decisions.md`). PERS-12 fatta l'8/11
(decreti di assenza protocollati in uscita e nel fascicolo, `staff_decrees`; conteggi per tipo di
contratto nel saldo con le regole della scuola in `/school/staff-absence-settings`; migrazioni
0209-0210; aperti: firma PAdES, rettifica del decreto, assenze senza domanda non contate, nessun
e2e web; «Da verificare» con un DSGA in `docs/decisions.md`). PERS-14 fatta l'8/11 (ore eccedenti e
attività aggiuntive per docente e mese dagli atti, `GET staff-extra-hours` e `/csv`, regola della
scuola in `/school/extra-hours-settings`, schermata `/segreteria/personale/ore-eccedenti`;
migrazioni 0211-0212; aperti: vista del docente in `/personale`, nessun e2e web; «Da verificare» in
`docs/decisions.md`). COMP-4 fatta l'8/11 (rendiconto precompilato: `GET appointments/:id/suggested-report`,
fonti per voce con «Ore dal registro» nel MOF, arrotondamento della scuola in
`/school/compensation-report-settings`; migrazioni 0213-0214; aperti: nessun e2e web di MOF e
nomine, fonti non ancora nella finestra di nuova voce; «Da verificare» in `docs/decisions.md`). ORG-2 fatta l'8/11 (organigramma pubblico in
Amministrazione trasparente, `organigram` di `GET public/schools/:codice/transparency`, solo nomi e
incarichi; la presidenza sceglie se, con la dirigenza, quali tipi e in quale sezione in
`/school/public-organigram-settings`, spento all'inizio; migrazioni 0215-0216; aperti: Playwright
«organigramma: la presidenza lo pubblica» di `admin.e2e.ts` da lanciare, coordinatori,
dipartimenti e commissioni non pubblicati; «Da verificare» in `docs/decisions.md`). TXT-1 fatta l'8/11 (formato
dei libri e tetto ridotto per formato con le riduzioni della scuola in Parametri; prospetto per anno
di corso e indirizzo con esito e `costs.csv`; delibera motivata del collegio `textbook_cap_motivations`;
migrazioni 0217-0218; aperti: tetti per indirizzo, allegato della delibera, prezzo facoltativo
nell'API, formato non modificabile; «Da verificare» in `docs/decisions.md`). TXT-2 fatta l'8/11
(libri della classe per studente e famiglia in `famiglia/[sid]/libri` e per il docente in
`classi/[id]/libri`, collegamento digitale anche dopo la delibera, codici di attivazione solo della
famiglia; scelte della scuola in `/school/textbook-list-settings`; migrazioni 0219-0220; aperti:
Playwright «la famiglia salva il codice», chi decide e privacy dei codici «Da verificare»). TXT-3 fatta l'8/11
(comodato d'uso dei libri: copie, domande in graduatoria con i criteri della scuola, soglia ISEE e
domanda senza ISEE scelte dalla scuola, consegne su domanda accolta, restituzioni, contributi;
`/libri/comodato` e `famiglia/[sid]/comodato`; migrazioni 0221-0222; aperti: Playwright delle due
schermate, risarcimento di una copia persa, notifiche alla famiglia; «Da verificare» in
`docs/decisions.md`). TXT-4 fatta l'8/11 (libri adottati per classe sulla pagina pubblica
`/scuole/[codice]/libri` e CSV delle adozioni, scelte della scuola in Parametri; migrazioni
0223-0224; aperti: tracciato AIE, «da acquistare», pubblicazione attiva all'inizio «Da verificare»
in `docs/decisions.md`). NOT-3 fatta l'8/11 (notifiche push con Web Push, browser in
`push_subscriptions`, testo scelto dalla scuola in Parametri, `sw.js` e attivazione da Notifiche;
migrazioni 0225-0226; aperti: Playwright del blocco push in Parametri da rilanciare, prova su
telefoni veri, default `generic` e informativa «Da verificare» in `docs/decisions.md`;
e2e web dell'8/11, domenica: falliscono tre prove legate al giorno: supplenze SUB-7,
bozza dell'orario, giornata del docente). RES-1 fatta l'8/11 (prenotazioni settimanali tutto o
niente, risorse con approvazione e blocco «Da approvare», aule nell'orario che bloccano le
prenotazioni con le campanelle del plesso della classe, regole della scuola in
`/school/booking-settings`; migrazioni 0227-0228; corretto anche «statistiche, prenotazioni,
libri» negli e2e web, che ora passa; aperti in `docs/tasks/RES-1.md` e nel diario: giorni di
chiusura, notifiche, colonna dell'aula nell'import e nella schermata dell'orario, serie intera;
«Da verificare» chi approva). DEL-1 fatta l'8/11 (votazione segreta delle delibere con
schede bianche e nulle, niente voto del presidente e parità respinta, la scuola sceglie se le
schede bianche contano; atto all'albo «A scrutinio segreto»; migrazioni 0229-0230; Playwright
`admin.e2e.ts` della delibera da rilanciare; «Da verificare» in `docs/decisions.md`). DEL-2 fatta l'8/11 (presenze per punto
all'ordine del giorno: chi esce prima di un punto o entra a un punto, la delibera conta i presenti
al suo punto, il verbale in bozza lo dice; migrazioni 0231-0232; Playwright `admin.e2e.ts` della
colonna nuova da rilanciare; entrate e uscite multiple non rappresentate). PROT-1 fatta l'8/11
(registro giornaliero di protocollo in conservazione: driver finto `PRESERVATION_DRIVER`, versamento
a mano con l'impronta del file versato, un invio riuscito non cambia più, modo, giorni vuoti,
scadenza e sabato scelti dalla scuola; migrazioni 0233-0234; Playwright dei due test verde in dev;
aperti il conservatore vero e l'invio automatico, PROT-9). PROT-5 fatta l'8/11 (registro di protocollo di
emergenza, DPR 445/2000 art. 63: apertura con la causa, numeri di emergenza, riporto in ordine nel
protocollo ordinario alla chiusura; prefisso, numerazione e chi autorizza scelti dalla scuola;
trigger che rendono definitivo un registro chiuso; migrazioni 0235-0236; Playwright dei due test
verde in dev; aperti annullamento prima della chiusura, allegati, CSV giornaliero, stampa su carta). PERS-13 fatta l'8/11 (presenze del
personale ATA: orario di servizio, badge, timbrature da foglio firme, file o API del rilevatore o a
mano con motivo, mese chiuso nella banca delle ore, riposo compensativo deciso come le domande
dello sportello e mai in un mese chiuso; schermata `/segreteria/presenze`; migrazioni 0237-0238;
aperti l'e2e Playwright della schermata, i formati dei rilevatori, il token per i rilevatori, il
foglio firme stampabile e le assenze a ore). STAT-1 fatta l'8/11 (valutazione d'impatto del
rischio di dispersione, da firmare dalla scuola con il DPO; la scuola sceglie chi vede i segnali,
`dropoutAudience` in `/school/risk-settings`; migrazioni 0239-0240; da rilanciare l'e2e Playwright
nuovo di `admin.e2e.ts` con l'API accesa; aperti registrazione delle letture e informativa). OPS-1 fatta l'8/11 (Dockerfile di produzione
per api, worker, migrazioni e web, utente `node`, `docker/compose.production.yml` con ClamAV,
`pnpm docker:check`; costruite e avviate con Docker vero il 9/11; nessuna migrazione; aperti peso
dell'immagine api, digest, ricetta Coolify). CLI-1 fatta l'8/11 (client TypeScript `packages/client` generato
dall'OpenAPI, anche per gli allegati in byte; nessuna migrazione: si resta a 0240; chi cambia le rotte rigenera
`pnpm --filter @registro/client generate`, in conflitto si rigenera dopo il merge; aperti 272 risposte
non descritte, better-auth, npm). PUB-1 fatta in parte l'8/11 (`publiccode.yml` completo,
`pnpm publiccode:check` in `pnpm check` con 14 test dello script; nessuna migrazione: si resta a 0240;
ora di livello umano: repository pubblico, `TODO` di url e contatti, validatore ufficiale, catalogo). PROT-7 fatta il 9/11
(segnatura di protocollo con codice IPA, AOO e registro della scuola in
`/school/protocol-segnatura-settings`, dirigente e DSGA; codici copiati e fissati su ogni
registrazione, `GET protocol/entries/:id/segnatura.xml`; migrazioni 0242-0243 (dopo la 0241 dei
giorni italiani); aperti: Playwright «protocollo: il DS scrive i codici della segnatura» di
`admin.e2e.ts` da lanciare con l'API accesa, XSD ufficiale, registrazioni di prima dei codici senza
segnatura; «Da verificare» in `docs/decisions.md`). PLAN-4 fatta il 9/11 (notifica `plan_to_sign` a chi firma
una versione approvata di PEI, PDP o PFI, solo l'id; tipi da avvisare scelti dalla presidenza in
`/school/plan-sign-notice-settings`; `sign()` e l'avviso usano `planSigners`; migrazioni 0244-0245;
aperti: avviso a ogni fase o solo alla prima, firma dello studente maggiorenne per PEI e PDP; e2e web non di PLAN-4 rossi il 9/11 alle 2:47: SUB-7
`label-content-name-mismatch` e «bozza dell'orario» di `admin.e2e.ts`). PLAN-5 fatta il 9/11 (lo studente maggiorenne legge e firma ogni suo piano, `role` della firma; i genitori di un maggiorenne firmano se la scuola lo prevede, `/school/plan-signature-settings`; l'avviso di PLAN-4 segue `planSignerRole`; «I miei piani» nel menu dello studente; `approval.presentMembers` e `qualification` dei componenti senza account; migrazioni 0246-0247; aperti: schermata dei componenti di un organo, studente componente del GLO, firma su carta del maggiorenne senza account; «Da verificare» in `docs/decisions.md`). PLAN-6 fatta il 9/11 (promemoria `plan_deadline` delle scadenze aperte di PEI, PDP e PFI, una volta per scadenza in `plan_deadline_reminders`; giorni e destinatari in `/school/plan-deadlines`, blocco in Parametri; `POST /plan-deadlines/reminders` e giro quotidiano del worker con `registro_schools_with_running_year()`; migrazioni 0248-0249; aperti: filtro per plesso, ora scelta dalla scuola, schermata di `GET /plan-deadlines`, e2e web «promemoria delle scadenze dei piani» da lanciare; il worker acceso va riavviato). PLAN-8 fatta il 9/11 (PFP degli studenti-atleti: tipo `pfp`, `student_athletes` con tutor scolastico e sportivo esterno, `/studenti-atleti`, motivo sportivo della giustificazione offerto dall'API con `GET students/:id/justification-motives`, scelte in `/school/student-athlete-settings`; migrazioni 0250-0252; aperti: e2e web da lanciare con l'API accesa, firma del tutor sportivo, `REASONS` fissi del modulo della famiglia, scuole già create senza `pfp` in `plan_sign_notice_kinds`; «Da verificare» in `docs/decisions.md`). PAG-3 fatta il 9/11 (avviso pagoPA stampabile in PDF e JSON con codice QR e ricevuta, `GET payment-notices/:id/{document,receipt}`; la scuola come ente creditore in `/school/payment-settings`, DSGA e dirigente, blocco in `/segreteria/pagamenti`; codificatore QR puro nel dominio; migrazioni 0253-0254; e2e web «pagamenti» verde; aperti: modello grafico ufficiale pagoPA, Data Matrix di Poste, cifra di controllo del CF, chi scrive il creditore; rossi alle 3:49 del 9/11, non di PAG-3, gli e2e web SUB-7 «firmato sul foglio», «bozza dell'orario» e «docente trova la sua giornata»). Gli e2e web
di `admin.e2e.ts` e `teacher.e2e.ts` falliscono (10) solo perché l'API sulla 3101 serve un `dist`
delle 19:54: riavviarla. Il worker acceso va riavviato dopo la build: chiama
la funzione nuova della 0168 e `registro_schools_with_pending_convocations()` della 0205.

0. **Generatore dell'orario** (richiesta dell'umano del 4/11, `docs/plans/2026-11-04-generatore-orario.md`):
   motore (ORA-1), dati (ORA-2), bozze dal worker (ORA-3), schermata e pubblicazione
   (`/segreteria/orario/generatore`), ritocchi a mano con ore bloccate (ORA-4), desiderata (ORA-5) e
   lezioni contemporanee (ORA-6) fatti; resta ORA-7 (Argo e Spaggiari). In sviluppo serve il worker acceso
   (`docs/development.md`). SUB-1 e SUB-4 fatte il 7/11 (anticipi ed entrate/uscite in SUB-6: famiglie avvisate tramite il registro); prove: PRV-1 fatta (allegato alla verifica) e PRV-2 fatta in entrambi (secondo passo nel compositore a c7f2a9e, 18/11); sottomodulo
   `tools/verifiche` aggiornato a ab83a76 il 7/11.

1. **Supplenze** (confronto con `teachers-table` del 28/10 fatto): il 29/10 fatte SUB-3 (ore
   coperte con «Togli», contese, nessuno in cima), SUB-2 (foglio firme e copia) e SUB-5 (sostegno;
   punti «Da verificare» con un DS in `docs/decisions.md`); restano SUB-1 (avviso con presa
   visione) e SUB-4. L'e2e `admin.e2e.ts` delle supplenze è cambiato (clic sul nome e conferma) e va
   rilanciato con gli altri.
2. **Priorità dell'umano: la segreteria digitale**, fase 9
   (`docs/plans/2026-10-27-segreteria-digitale.md`): COMP-1, 2 e 3 fatte il 3-4/11 (COMP-4, ore
   precompilate, l'8/11); PERS-8 fatta il 4/11 (fascicolo, `/segreteria/personale/[id]`): PERS-9, 11, 12 e 14 fatte l'8/11;
   ORG-2 (organigramma pubblico). Libri di testo: TXT-1, TXT-2, TXT-3 e TXT-4 fatte. Una migrazione per volta.
3. Poi, dall'indice `docs/gaps.md`: medie MOB-1, TS-1; le difficili
   con le specifiche già scritte.

## Da seguire sempre: lo strumento delle supplenze della scuola

L'umano chiede di tenere d'occhio `teachers-table` (nella cartella Sites dell'umano, fuori dal
repository: strumento della referente delle supplenze del Buontalenti, JS senza framework). A ogni
sessione: `git -C ~/Sites/teachers-table log --oneline 0cf25d4..HEAD` (ultimo commit esaminato:
**0cf25d4** del 3/11); per ogni novità sulle supplenze aggiornare le schede `SUB-*` o il cruscotto
(`packages/domain/src/cover.ts`, `apps/api/src/cover/cover.service.ts`), poi aggiornare qui l'hash.
Solo lettura: non si modifica e non si copiano mai i suoi dati (orario vero, cifrato, fuori da git).

## In attesa dall'umano

- Spazio su disco: risolto il 28/10 (38 GB liberi). Il disco virtuale di Docker pesava 147 GB;
  l'umano ha lanciato `docker image prune -a`. Se torna a riempirsi: `docker system df`.
- Un DSGA che rilegga i flussi della segreteria digitale (ADM-1); credenziali e contatti per capire
  cosa offrono davvero SIDI, NoiPA e PDND (INT-1).
- Via libera per iam-proxy-italia (disco + `/etc/hosts`) per SPID e CIE dal vivo;
  repository remoto; contatti per sicurezza e codice di condotta.
- Repository remoto: GitHub privato (scelta del 30/10); l'umano crea la repo, poi `git remote add
  origin` e il primo push con la sua conferma. `gh` non è installato; la storia è pulita (controllata
  il 30/10: nessun `.env`, chiave o token).
- Sottomoduli (scelta del 30/10): `tools/verifiche` aggiunto; `teachers-table` entra come
  sottomodulo quando l'umano gli crea un repository su GitHub.
- Scelte: partner pagoPA (PAG-1), SMTP nell'UE (NOT-2), quota TRIP-3; licenza del logo CIE
  (`docs/decisions.md`).
- Far verificare le voci «Da verificare» di `docs/decisions.md` e «Da decidere» di `docs/security.md`.

Si lavora **in dev, senza build** (richiesta dell'umano del 28/10): API `nest start --watch` sulla
3101 (variabili da `.env`), web `next dev` sulla 3100. Il 28/10 liberati 38 GB (worktree vecchi,
cache `.turbo` e `.next`, la copia di prova di OpenCode); nei dati di sviluppo c'è una 5ª A di prova. Account: `docente|segreteria|preside+1yv581@example.test`, password
`password-di-sviluppo`.
