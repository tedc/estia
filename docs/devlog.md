# Diario di sviluppo

Una voce per sessione, la più recente in alto: cosa è entrato, numeri, cosa resta aperto.
Breve: i dettagli stanno nei commit e nei documenti.

## 2026-12-05: handoff, SUB-10 e Lezioni in `main`, minisito committato, test di PLAN-6 senza data

In `main` dal 23-24/11: integrate-lezioni (Lezioni e cassetto, migrazioni 0313-0314) e SUB-10 (0315-0316),
tutte applicate al database di sviluppo. Minisito: freccia di «Cambia punto di vista» che scende invece
di andare a destra (e ↗ in diagonale), 18 frasi allineate al codice con due giri di agenti e una
verifica per frase (cose già fatte dette «previste», funzioni chiuse dopo il 20/11: accesso, prese
visione, accessibilità, ordini, documenti, collaboratori); committato insieme al lavoro Jekyll di
OpenCode. `apps/api/src/student-plans/plan-6.e2e.test.ts` falliva dal 1/12: la scadenza di default del
PDP (fine novembre) era passata; ora il test sposta la scadenza a una settimana da oggi. Check verde
con `SITE_BUILD_DOCKER=1`: domain 1181, db 338, api 1244 (3 saltati), web 98, lezioni 115, lesson-deck
152. Una prima esecuzione è caduta all'avvio per `ENOTEMPTY` su `node_modules/.vitest-cache` (corsa fra
pacchetti, ripassata). Schede nuove SUB-11 (umano) ed EDC-1. Restano: e2e e foglio stampabile di
SUB-10, Pages da attivare, TOOL-8.

## 2026-11-24: uscita anticipata della classe, chi esce e chi resta (SUB-10, ramo card/sub-10)

Regola dell'umano: senza il visto della famiglia il minorenne non esce prima con la classe. Dominio
`exit-clearance.ts` (`exitClearance`, `checkIndividualExit`, 17 test), parametro `CLASS_EXIT_CLEARANCE`
(GET e POST di school/class-exit-clearance-settings, blocco in `/segreteria/parametri`), migrazioni 0315-0316
(`class_exit_paper_vistos`, tre colonne di `schools`, RLS e grant, test nel database), `GET
classes/:id/early-exit-clearance`, «Visto sul diario» con annullamento, uscita del singolo rifiutata o
avvisata in `POST attendance-events` (`AttendanceCreatedSchema.warning`), client rigenerato, e2e dell'API
con un'altra scuola che non vede nulla (8 test). Webapp: blocco «Uscita anticipata alle HH:MM» nel registro
della classe e nell'appello. Aperto: e2e della webapp, foglio stampabile per i collaboratori.
Dopo la revisione: conta il visto dell'avviso ancora in piedi (anche dopo un'uscita più tarda), non quello
di un avviso ritirato; la richiesta della famiglia non conta se rifiutata o se chi l'ha fatta è stato escluso;
assenti e già usciti in «Non sono a scuola» (`away`), mai fra chi resta; «Annulla» del visto sul diario anche
quando la scuola non prende più la carta; e2e a 11 (supplente del giorno, studente 403, richieste).

## 2026-11-23: integrazione di «Lezioni» e del cassetto del docente, e LEZ-7 (`integrate-lezioni`)

Sul ramo `integrate-lezioni` sono entrati lane/lezioni e lane/drawer; il salto del foglio delle supplenze di
domenica resta quello di `main` (una sola versione). Le migrazioni 0313-0314 del cassetto seguono la 0312,
`_journal` e `prevId` in fila, 315 migrazioni su un database nuovo e `drizzle-kit generate` senza differenze.

- **LEZ-1…LEZ-5, LEZ-14** (22/11): `packages/lesson-deck` puro (regola `lesson-deck-is-pure`): modello e file v1
  con `migrate` e id stabili, zod `LessonDeckSchema` in contracts tenuto d'accordo da un test; `projectSlide` e
  `projectDeck` per muro, studenti e famiglie senza note, `ProjectedDeckSchema` stretto; 35 controlli con codici
  stabili, consigli che non bloccano mai, preset `generic` e `storia-arte`, `resolveRules` a tre strati;
  `canonicalJson`, `diffDecks`, `mergeDecks` per id di slide con mio, l'altro, tutti e due nella regia e le
  immagini scelte dal docente mai perse; `reducePresenter` e i messaggi fra Regia e proiezione; `check-deck` e i
  comandi `lezione-scrivi` e `lezione-valida`. Review: zoom e carte tenuti se si modifica prima della slide,
  preset sconosciuto rifiutato, esempio del formato in pubblico dominio.
- **LEZ-8…LEZ-11, LEZ-13** (23/11): `apps/lezioni` sito statico: tela 1280×720 mai sotto 22/34 con «troppo
  lunga», temi Lavagna, Chiara, Alto contrasto misurati; Regia con gobbo nell'ordine di arthistory, tempi, Nero,
  Solo slide, A−/A+ per aula, tasti solo col fuoco e spegnibili (P proiezione, D pausa); «Scrivi» una slide per
  volta con «Da sistemare» che porta al campo, barra del tempo e striscia del ritmo; «Stampa» con dispensa
  senza note, scaletta e foglio delle risposte. Review: la Regia ricaricata tiene canale, slide, tempo e file;
  `Segmented` stilato e niente scorrimento di lato a 320 px; Scrivi tiene tutte le slide ritirate.
- **TOOL-48, LEZ-6, TOOL-49** (22/11): il cassetto del docente (elementi, versioni solo in aggiunta, prove date),
  letto solo dall'autore con una seconda policy RLS restrittiva, 409 `drawer_version_conflict`, duplica, ritiro
  con motivo, prova di una verifica; il genere `lesson_deck` con agganci per genere e unione sul server,
  `POST lesson-decks/upload`, `GET lesson-decks/:id/file`; «Verifica» dentro il registro sul cassetto (Le tue
  prove, Salva e ⌘S, conflitto, modelli, prove ritirate, avviso dei lettori vero con ogni parametro).
- **Allineamento di LEZ-6**: tolti i due sostituti (`deck-merge.ts` e lo zod minimo): il cassetto legge con
  `LessonDeckSchema`, impronta `canonicalJson` e unione `mergeDecks` del pacchetto, che ha ora una build
  CommonJS in `dist/` per l'API (condizione `require`, copiata nell'immagine Docker); il 409 porta anche `id` e
  `reason` dei conflitti; client rigenerato.
- **LEZ-7**: «Lezioni» dentro il registro (sessione, `NEXT_PUBLIC_REGISTER_SESSION_API_URL`): «Le tue lezioni»
  (cerca, nuova, apri un file, apri, duplica, ritira col motivo, ritirate), «Salva» e ⌘S fanno una versione,
  l'unione del registro entra nella pagina («unita con la versione N»), lo stesso campo cambiato dalle due parti
  si sceglie campo per campo e si salva sull'ultima; niente Drive né «Salva su file», «Scarica» con `deckId` e
  `basedOn`. 7 test unitari sul cassetto finto che unisce come l'API, e2e `inside.e2e.ts` (2) con axe.

Check con `TURBO_FORCE=true` sul database nuovo `registro_test_lezioni_int`: domain 1167, db 335, api 1230 (3
saltati; i 14 di `deck-merge.ts` ora sono nel pacchetto), web 94, ui 23, tool-kit 33, test-paper 32, client 15,
lesson-deck 152, lezioni 115, verifica 26, supplenze 16, orario 9, script 53. `pnpm build` verde. e2e della web con `next start`
(3623-3624) 136 su 137 in 6,6 minuti: `tastiera.e2e.ts` contava anche il blocco dell'agenda fra i giorni (si
vede solo nelle settimane con la verifica di prova), corretto e ripassato (11 su 11). Strumenti: verifica 3/3,
supplenze 2/2 e collegata 1/1, orario 2/2 e collegato 2/2, lezioni dentro il registro 2/2 e da sole 18/19 (un
test fermo per minuti, ogni volta un altro: ripassato, vedi `docs/known-issues.md`). Next 16.4.2 ferma ancora la prima `next build` con l'avviso di sicurezza: rilanciata, non aggiornata
(TOOL-8). Instabili segnati in `docs/known-issues.md`: un test su venti degli e2e da soli di «Lezioni» con due
pagine si blocca; `apps/api/src/scrutiny/outcomes.e2e.test.ts` una volta su tre nel check completo. Schede nuove TOOL-58…62 e
LEZ-42…45; decisioni dell'umano LEZ-20, LEZ-22, LEZ-24, LEZ-27 in `docs/decisions.md`. Restano LEZ-12, LEZ-15,
LEZ-16, la vista degli studenti (LEZ-19) e le schede nuove.

## 2026-11-22: minisito su Jekyll

Scelta dell'umano: cinque pagine con front matter, layout e include comuni, menu da dati condivisi;
design animato e URL `.html` preservati. Contenuti allineati a strumenti, documenti/consegne e giudizi
del 21/11; nuova illustrazione della Relazione finale in home. Jekyll 4.4 con lockfile, build locale
Ruby/Bundler o Docker opzionale, CI e Pages aggiornati: si pubblica solo `site/_site/`.
Controlli su HTML generato, esclusione di template Liquid e gemme dai controlli non compatibili.
`SITE_BUILD_DOCKER=1 pnpm check` verde (task dei pacchetti dalla cache), test script 53; browser 26
scenari verdi, zero violazioni axe, 8 risultati incompleti da verifica manuale. Nessun push/deploy;
restano revisione visiva e scelta del segno, non approvati implicitamente dalla migrazione.

## 2026-11-21: revisione avversaria di `integrate-security`

Ogni unione rivista contro i due genitori: nessuna riga persa se non le scelte dichiarate (`Dialog` con
il `FocusScope`, un fieldset per lo scrutinio, `NavItem` in `family-nav.ts`). Migrazioni 0290-0312
contigue, `_journal` crescente, catena dei `prevId` intatta, SQL rinumerato uguale a quello dei rami;
313 migrazioni su un database nuovo e anche da 0289 in su, `drizzle-kit generate` senza differenze; enum
e notifiche solo in aggiunta. Corretti: DOC-3 dava la relazione «destinatario» con `ctx.roles` invece
dei ruoli effettivi della sessione (aggirava metodo di accesso e secondo fattore, SEC-1 e SEC-4);
`/accedi` dice «troppi accessi da questa rete» al 429 di Better Auth; i numeri vecchi nei commenti delle
migrazioni e nelle schede DOC-3, DOC-4, ORD-3, ORD-8; unito di nuovo `main` (LEZ-21, TOOL-56/57).
`TURBO_FORCE=true pnpm check` verde, `pnpm build` verde, e2e della web con `next start` 137 su 137 in
6,2 minuti (con `caffeinate`: senza, il Mac va in stop e due test durano 13-16 minuti).

## 2026-11-21: integrazione di sicurezza, accessibilità, strumenti P0, documenti e ordini (`integrate-security`)

Sul ramo `integrate-security` (sicurezza SEC-1..15, SEC-17, SEC-20, migrazioni 0290-0301) sono entrati,
uno per volta: `main` (schede TOOL-16..55 e la decisione sugli strumenti dentro il registro), i cinque
gruppi di accessibilità (A11Y-1/2/16 con TOOL-3; A11Y-3/4/12/18; A11Y-5/8/13/14; A11Y-6/7/9/10/11;
A11Y-15), lane/tool-p0 (TOOL-16, TOOL-17), lane/doc (DOC-2, DOC-3, DOC-4) e lane/ord (ORD-3, ORD-8).
Migrazioni rinumerate dopo quelle di sicurezza: a11y_16 0302-0304, documenti 0305-0308 (la 0305 apre
ancora con `ALTER TYPE document_kind ADD VALUE`), ordini 0309-0312; istantanee rifatte sopra lo schema
unito con la catena dei `prevId`, `drizzle-kit generate` senza differenze, 313 migrazioni su un database
nuovo. Unioni non banali: `NavItem` in `apps/web/src/lib/family-nav.ts` con `countOf`; il modulo delle persone tiene
l'invito di SEC-2 e segna il codice fiscale sul campo; `Dialog` tiene il `FocusScope`; i giudizi di
ORD-8 seguono SEC-7 (scrive chi ha la cattedra, annulla chi l'ha dato o `mayAnnulOthersActs`). Corretti
gli e2e: SUB-7 con `exact: true` (già nei rami), «Simula il pagamento» che con `next start` non c'è (il
test chiede il pagamento all'API), `judgements.e2e.ts` in un progetto che gira per ultimo (aggiunge una
classe della primaria al docente di prova, prima in ogni elenco). Check con `TURBO_FORCE=true` sul
database nuovo `registro_test_integrate`: domain 1157, db 329, api 1206 (3 saltati), web 94, ui 23,
tool-kit 33, test-paper 29, client 15, verifica 15, supplenze 16, orario 9, script 53. `pnpm build`
verde. Playwright headless con `next start` (web 3500, API 3501): 137 su 137 in 6,4 minuti; strumenti
da soli verifica 2, supplenze 2, orario 2, collegati a API e web veri supplenze 1, orario 2. Next 16.4.2 ferma la prima `next build` con l'avviso di sicurezza: rilanciata, non
aggiornata. Schede nuove A11Y-20 (certificati e decreti come pagina), A11Y-21 (strumenti), A11Y-22
(errori sul campo negli altri moduli); SEC-23..26 nell'indice. Restano SEC-16, SEC-18, SEC-19, A11Y-17,
A11Y-19, la conferma dell'indirizzo AgID e la scala del tabellone come parametro (A11Y-9, all'umano).
## 2026-11-21: schede di parità con i vecchi strumenti (TOOL-16..TOOL-47)

Dal confronto verificato fra i vecchi strumenti (`tools/verifiche`, teachers-table) e i nuovi
(`apps/verifica`, `packages/test-paper`, `apps/supplenze`, il cruscotto del registro): 32 schede, 20 per
«Verifica» e il salvataggio, 12 per «Supplenze». Due errori in P0: con «Solo le lettere» la fila B e la
semplificata spostano le lettere e la chiave (TOOL-16, `versionChoice` non legge `lettersOnly`); il
Drive riscrive senza controllo un file cambiato altrove (TOOL-17). `SIMPLIFIED_OPTIONS = 3` è una
scelta fissa nel codice (TOOL-24). Tre decisioni per l'umano: segnalazioni come issue (TOOL-35), orario
cifrato (TOOL-46), lavoro in più persone senza registro (TOOL-47). Nessun dato di teachers-table letto.

## 2026-11-20: sicurezza e accessibilità fermate a metà per un riavvio

Strumenti in main (b3bd87ea). Correzioni di sicurezza SEC-1..17/20 costruite e revisionate in cinque
rami; integrazione avviata in `../registro-security`: gruppo identità unito (migrazioni 0290-0291),
merge del gruppo sessione interrotto su un conflitto in `auth.ts`. Correzioni A11Y-1..18 e TOOL-3
interrotte prima del commit nelle copie `wf_171b0cea-daf-*`. Come riprendere: `memory/current-task.md`.

## 2026-11-20: animazione dell'intero minisito, non della sola hero

Chiarimento dell'umano: il movimento deve accompagnare tutte le cinque pagine. Script condiviso,
ingressi sfalsati di titoli/sezioni/diagrammi/footer, galleria allo scorrimento, hover/focus,
progresso di lettura e transizioni native fra pagine compatibili. La scena della home ora ripete
pubblicazione, avviso e presa visione con una busta visibilmente in movimento; pausa e riavvio
locali, nessuna attività quando fuori vista. Comando nell'header per fermare tutta la pagina,
inclusi effetti CSS; movimento ridotto, focus e stampa interrompono gli effetti senza nascondere
contenuti. Nessuna dipendenza, dato salvato o modifica alla webapp. Test browser ripetibile
`pnpm site:browser`, con server temporaneo sotto `/registro/`: verifica chiamate reali alle
animazioni e funzionamento dei comandi. Corretti un effetto CSS residuo dopo la pausa e
l'orbita che debordava a 1024 px. Testi e approvazione grafica ancora all'umano; nessun deploy.
Verifica finale: 26 scenari browser passati, axe 0 violazioni (incompleti delle illustrazioni
ancora dichiarati), 48 test script verdi; Biome sui file del sito, typecheck, livelli, documenti,
Dockerfile e publiccode superati. Il check globale non è concluso: i test concorrenti incontrano
`ENOTEMPTY` sulla cache Vitest condivisa; rilancio seriale parzialmente verde, interrotto dal
timeout di 200 s. Nessuna modifica ai file degli altri flussi per aggirare il problema.

## 2026-11-20: integrazione degli strumenti separati (TOOL-0, TOOL-4, TOOL-2, TOOL-1) in main

Entrati in `main`, dal ramo `integrate-tools`, i tre rami degli strumenti, ognuno con la sua fusione di
TOOL-0: una sola migrazione 0289 (`0289_tool_0_client_scopes`, i sei permessi; `drizzle-kit generate`
non trova altro), applicata su test e sviluppo. TOOL-2 e TOOL-1 decidevano in due modi chi collega uno
strumento (`mayConnectTool` e `SCOPE_CAPABILITY`): ora una regola sola, `SCOPE_CAPABILITY` con una o più
capacità per permesso (supplenze a `teaching` o `presidenza`, verifiche a `teaching`, orario a
`register.admin`), al consenso e a ogni chiamata. Prima prova con il database: corretto il test di
`/client/disconnect` (corpo JSON vuoto), gli e2e collegati («Consenti» esatto) e Biome sul file
`.demo-tool.json` scritto dagli e2e. Check con `TURBO_FORCE=true` e database di test: domain 1058,
db 299, api 1035 (3 saltati: pagoPA, voluto), web 65, client 15, ui 6, tool-kit 25, test-paper 23,
verifica 15, supplenze 16, orario 9, script 48. Playwright headless: tre strumenti da soli (2+2+2),
Orario e Supplenze collegati a API e web veri (2+1); `pnpm build` verde. Next 16.4.2 ferma spesso
la prima `next build`/`next dev` con l'avviso di sicurezza (TOOL-8). Nuove schede TOOL-5…TOOL-15;
resta TOOL-3.

## 2026-11-20: integrazione di DOC-1, ORD-2 e SUB-9 in main

Entrati in `main` tre rami: modelli di documento della scuola (DOC-1, migrazioni 0284-0285), ordini di
scuola come dati (ORD-2, 0286: SQL non solo additivo approvato dall'umano, rinumerato da 0284; decisione
ORD-1 in `docs/decisions.md`; l'elenco locale degli ordini di DOC-1 diventa `SCHOOL_LEVELS`), foglio
delle supplenze per i collaboratori scolastici (SUB-9, 0287-0288, rinumerate). Prima, `turbo.json`:
`.env` e le `TEST_*` nella chiave dei test, così un'esecuzione con il database non riusa quella
senza. Check con `TURBO_FORCE=true` e database di test: domain 1023, db 299, api 1026 (3 saltati: il
contratto del driver pagoPA, voluto), web 65, client 15, script 48. SUB-9 provata per la prima volta
con il database: corretti due e2e dell'API (codice meccanografico da `/me/school`, vigilanza riaccesa
nell'ultima prova), la pagina d'arrivo di ATA e referenti nella web (restava su «Apro il registro…»)
e un e2e del telefono; Playwright: SUB-9 verdi su telefono e desktop. Migrazioni su test e sviluppo.
Aperti: DOC-27 (nuova scheda), punto 6 di SUB-9 in TOOL-2, ORD-4/7/20/26.

## 2026-11-20: movimento della presentazione più leggibile

Su feedback «non si capisce se sia animato», aggiunto ingresso sfalsato dei tre elementi della
scena (1,26 s totali), pulsante «Rivedi l'animazione» e transizione di 440 ms tra le prospettive.
Niente loop: stampa e movimento ridotto annullano i movimenti e ripristinano il contenuto;
con movimento ridotto una nota sostituisce il replay. Chromium: 34 controlli passati, ingressi,
replay, tastiera/touch, click rapidi, stampa, no-JS e cambio preferenza durante le animazioni;
layout senza overflow o sovrapposizioni a 1440/390/320 px, axe 0 violazioni (restano i controlli
incompleti delle illustrazioni già verificati separatamente). Nessuna modifica ai testi di
progetto, al brand o al prodotto applicativo.

## 2026-11-20: minisito, nuova proposta dai riferimenti portfolio

L'umano rifiuta l'impostazione povera e indica Awesome GitHub Pages Portfolios. Esaminati
visivamente galleria, Yorben, Diyor, 0-draft ed Erwin. Nuova home chiara: registro, telefono e
comunicazione nella stessa scena, selettore reale Docente/Famiglia/Segreteria, galleria
asimmetrica e indice dei flussi; stile delle cinque pagine coordinato. Brand e payoff invariati,
nessuna modifica alla webapp. Piccolo JS locale progressivo: tastiera, annuncio del ruolo,
frammenti diretti, fallback senza JS, stampa completa, movimento ridotto e niente tilt su touch.
Nessuna dipendenza, rete o storage nelle interazioni. Testi da rivedere in seguito, come chiesto.
`pnpm check` verde (9 task dalla cache, 48 test script eseguiti). Browser: 20 combinazioni
pagina/larghezza (1440/900/390/320), 13 controlli funzionali passati e nessun overflow documentale.
Axe 0 violazioni; incompleti di contrasto sulle illustrazioni e frecce verificati con palette
effettive, minimo 4,54:1. Nessuna certificazione implicita. Proposta ancora da approvare;
nessun push, deploy o build. Guida e ricetta di verifica in `docs/site.md`.

## 2026-11-20: tutti gli ordini di scuola e documenti automatici: schede

Decise dall'umano: copertura di ogni ordine e compilazione nel registro di ogni documento fatto a
mano. Analisi del codice e delle norme, 56 schede: ORD-1…ORD-30 (ordini come dati, valutazione
della primaria, esame del primo ciclo, infanzia, CPIA, comprensivi) e DOC-1…DOC-26 (motore dei
modelli, consegne alla segreteria, programma svolto, piano di lavoro, relazioni, progetti, uscite).
Due piani in `docs/plans/`. Aperto: le scelte di ORD-1 (serve l'umano: cambia l'unicità delle classi)
e la verifica delle norme con scuole vere (ORD-30, DOC-22).

## 2026-11-20: terzo segno Estia e minisito multipagina

Aggiunta alla tavola la proposta C: tre persone attorno a uno spazio comune, senza cupola;
originale e variante testa/spalle conservati, payoff «La scuola, insieme.». Creato il minisito
statico `site/` con 5 pagine: introduzione, progetto, funzioni, sviluppo e domande. Font e
fiordaliso invariati, segno originale provvisorio; contenuti distinguono codice presente,
gateway simulati e condizioni ancora necessarie per l'uso reale. Nessun account, tracker o dato
scolastico. Workflow Pages pubblica solo `site/`, senza build o nuove dipendenze; nessun push
o deploy eseguito. Guida `docs/site.md`, nuovo `pnpm site:check` incluso in `pnpm check`, 34 test
del controllore (48 test script totali). `pnpm check` verde: 9 task dalla cache, script e
controlli eseguiti. Chromium: sito e tavola a 1440/900/390/320 px, tastiera, immagini e link
sotto `/registro/` verdi, axe WCAG 2.1 A/AA senza violazioni o incomplete. Restano scelta del
pittogramma, revisione testi e prima pubblicazione a cura dell'umano con repository/Pages attivi.

## 2026-11-20: Estia, payoff precedente e alternativa all'omino a «I»

Ripristinato nella tavola il payoff preferito dall'umano «La scuola, insieme.», tolto
«La scuola è di tutti.». Conservato il pittogramma originale e affiancata una variante con
testa e spalle (`docs/design/estia-mark-person.svg`) al posto dell'asta verticale che ricordava
una «I» sotto la cupola. Confronto del marchio e campioni a 80/32/24/16 px; stesso arco,
azzurro e font. Solo anteprima, nessuna modifica al prodotto. Pittogramma da scegliere.

## 2026-11-19: Estia, scartata la «e»

L'umano rifiuta il monogramma perché richiama l'euro; preferiva la soglia precedente, ma non
ne era del tutto convinto. Ripristinata nella tavola e nell'SVG di prova la soglia originale,
confrontata con quella più decisa. Font e azzurro invariati, payoff ancora non scelto.
Solo anteprima, nessun asset dell'app cambiato. Segno da rifinire, non approvato.

## 2026-11-19: Estia, studio 03 con segni e payoff a confronto

Colori e Helvetica Neue dello studio 02 piacciono all'umano; richiesta di azzurro meno neutro,
pittogramma più spinto e payoff. Tavola `docs/design/estia.html`: fiordaliso #496FA6, nebbia
azzurra, «e» aperta come segno principale e soglia più decisa come alternativa; confronto a
80/32/24/16 px. Payoff «La scuola è di tutti.» e alternativa «La scuola, insieme.».
Solo anteprima, nessun asset dell'app cambiato. Chromium a 1440/390/320 px: 13/13 immagini,
nessun overflow o riduzione dei campioni, axe WCAG 2.1 A/AA 0 violazioni e 0 incomplete.
Contrasto fiordaliso/bianco 5,11:1, fiordaliso/nebbia 4,55:1; docs:check e diff:check verdi.
Restano da approvare tono di azzurro, segno e payoff prima dell'applicazione al prodotto.

## 2026-11-19: Estia, studio 02 dopo la revisione dell'umano

Prima proposta rifiutata per colori e tipografia; pittogramma «quasi». Richiesta:
«contemporanea ma non elettrica». Rifatta la tavola `docs/design/estia.html`: blu ardesia,
bianco, nebbia, piccolo accento salvia, Helvetica Neue senza serif; asset di prova separato
`docs/design/estia-mark.svg`. Solo anteprima: marchio nell'app non modificato, UI istituzionale
invariata. Stato, decisioni e INF-3 allineati per non trattare la prima identità come approvata.
Lint e percorsi documentali verdi; Chromium desktop 1440 × 1000 e telefono 390 × 844:
nessun overflow, 5/5 immagini caricate, axe WCAG 2.1 A/AA senza violazioni o incomplete.
Da rivedere lo studio con l'umano prima di applicare al prodotto. Nessuna build.

## 2026-11-19: prima identità Estia

Nome scelto dall'umano: **Estia**. Prima proposta visiva terracotta/avorio, soglia aperta con
persona, payoff «La scuola, insieme.»; il prodotto mantiene Titillium e blu istituzionali.
Guida `docs/brand.md`, tavola offline responsive `docs/design/estia.html`; marchio condiviso in
login e shell, metadata, manifest e icone PWA rigenerate, fallback push, README e publiccode.
Nessuna dipendenza o migrazione; identificatori tecnici invariati. Tre nuovi test, web **61 verdi**.
`pnpm check` verde (9 task, 8 dalla cache; Postgres attivo); browser Chromium su tavola e login
in dev, desktop 1440 × 1000 e telefono 390 × 844: immagini caricate, nessun overflow, axe senza
violazioni WCAG 2.1 A/AA. Contrasto marchio 5,73:1. Nessuna build, come da flusso dev.
INF-3 resta aperta per revisione visiva, testi backend e verifica nome/marchio/dominio prima del lancio.


## 2026-11-19: strumenti nuovi, non quelli che esistono

L'umano ha precisato: verifica, supplenze e orario si fanno **nuovi**, come app di questo repository
che vivono da sole e si collegano al registro; non si usano il compositore `~/Sites/verifiche` né
`teachers-table`. Riscritti il piano `docs/plans/2026-11-18-strumenti-separati.md`, le schede TOOL-1…3,
nuove TOOL-0 (base comune: packages/ui (nuovo), modello di app, collegamento) e TOOL-4 (verifica nuova), e
`docs/architecture.md`. Da decidere con l'umano: il sottomodulo `tools/verifiche` e i due commit del
collegamento nel compositore (c1ab2a7, c7f2a9e, non mandati su GitHub).
## 2026-11-10: connettori delle videoconferenze lasciati come TODO

Scelta dell'umano: connettori automatici opzionali rinviati, flusso CSV invariato. FUP-77 ora e
aperta a piu fornitori (non solo Meet/Teams), senza dipendenza da una scuola specifica; test
simulati distinti dalla verifica su ambiente autorizzato. Allineati guida, architettura,
decisioni, indice delle mancanze e memoria. Nessuna modifica al codice o nuova dipendenza.

## 2026-11-10: verifica browser dei resoconti delle sedute

Conclusi i due scenari di `apps/web/e2e/meeting-connections.e2e.ts`: **2 su 2 verdi** in dev,
con controlli axe. Coperti importazione e invalidazione dell'anteprima, confronto senza modificare
l'appello, permessi del docente, storico, annullamento e stampa isolata. Il secondo scenario prova
il segretario dell'organo su schermo da telefono (390 x 844), anche con verbale gia approvato.
Rilanciato `pnpm check`: verde, 9 task riusciti, con riuso della cache Turbo dove applicabile.
Aggiornata la memoria con la chiusura della verifica; restano FUP-77/78 e le verifiche con scuola/DPO.

## 2026-11-09: sedute online e resoconti di connessione

Entrati contratti, dominio, API `meeting-connections` e UI in `/organi` e `/organi/sedute/[id]`:
link HTTPS alla convocazione, file CSV UTF-8 o UTF-16 con BOM (400 kB prima della lettura,
100000 caratteri decodificati), mapping, anteprima invalidata al cambio input, conferma
dell'occorrenza, storico, annullamento motivato e stampa isolata. Nessun effetto su appello,
quorum, firme o verbali; nessun CSV grezzo conservato. La 0283 fissa gli stati per convocato in
`comparison_snapshot`, inclusi ambiguo e senza account; solo `present`/`source` seguono l'appello
attuale, senza riabbinare email correnti. Orari oltre 6 cifre frazionarie rifiutati. Migrazioni
0281-0283 applicate solo allo sviluppo locale `registro`; database di test gestito dai test.
Client rigenerato e test OpenAPI del client verdi. **`pnpm check` globale verde**
con DB attivo (9 task riusciti): API 1000 passati + 3 skip opzionali dei provider, DB 287,
script 14; lint e docs:check verdi. Verifiche mirate dell'area: dominio 103, API 13, DB 6;
web 55 unitari passati. Verifica dei due scenari browser conclusa il 10/11, nella voce sopra.
Guida `docs/meeting-connections.md`,
architettura, API, modello dati e decisione aggiornati; restano FUP-77/78 e la validazione con
scuola/DPO di regolamento telematico, dati minimi, conservazione e policy/licenze del tenant.



## 2026-11-09: messe a disposizione da un modulo pubblico (PERS-10)

Entrato: PERS-10. Modulo pubblico `/scuole/<codice>/mad` senza accesso (dati, classi di concorso o
profili, titoli, curriculum PDF/DOCX/ODT con antivirus, campo nascosto contro i robot, al più tre
da confermare per email), conferma dall'email con protocollo in entrata riservato e ricevuta; la
segreteria del personale le cerca per classe di concorso in `/segreteria/mad`, scarica il
curriculum (in `audit_log`), le annulla con motivo, le convoca per email e registra la risposta
una volta; la scuola sceglie apertura (chiuso all'inizio), conservazione (12 mesi), ore per
confermare e rispondere, campi, ordine, informativa, dichiarazione, classe del titolario e chi
protocolla (`/school/mad-settings`); il worker manda le email e svuota sul posto i dati scaduti o
mai confermati. Migrazioni 0257-0258 (tre tabelle `mad_*` con RLS, 12 colonne su `schools` con
vincolo e chiave esterna di chi protocolla, trigger di guardia, due funzioni del worker). Unito
accanto a PERS-9 (`publicSchool` condivisa, due blocchi del worker). Dalla revisione: annullare una
MAD cancellata dà `mad_erased`, classe del titolario controllata al salvataggio, chi protocolla
deve avere l'incarico in corso, nel modulo si riprova solo l'allegato del curriculum. Client
`packages/client` rigenerato. Test: dominio 772, db 234, api 889, web 21, client 15, script 14
(db `mad.test.ts` ed e2e API `mad.e2e.test.ts` eseguiti la prima volta e verdi). Aperto: lo
storage non cancella i byte del curriculum; l'accettazione da MAD non passa ancora dal flusso di
PERS-9 (invito, contratto, cattedra) né compare da «graduatoria esaurita» in
`/segreteria/convocazioni`; `normalizeMadPost` e `madMailerOf` da unire a quelli di PERS-9; e2e
Playwright del modulo pubblico con `expectAccessible`; testi e conservazione da verificare con il
DPO.

## 2026-11-09: rimborso di un avviso pagato (PAG-6)

Entrato: PAG-6. Rimborso di un avviso pagato (`POST payment-notices/:id/refund`, una volta, chi ha
`payments.manage`: motivo, giorno del bonifico, importo facoltativo, riferimento CRO/TRN), stato
`refunded` con il pagamento e la ricevuta che restano, `refundedCents` nel riepilogo; scelte della
scuola in `/school/refund-settings` (parziale sì, riferimento del bonifico no all'inizio); pulsante
«Rimborso» in Pagamenti, rimborso visibile alla famiglia e blocco in Parametri. Dominio:
`checkRefund`. Migrazioni 0255-0256 (colonne `refund_*` su `payment_notices` con vincolo, due
colonne su `schools`, funzione di guardia sostituita: un avviso pagato cambia solo per il suo
rimborso, una volta). Unito a PAG-3 (ricevuta e avviso stampabile accanto al rimborso), client
`packages/client` rigenerato. Test: e2e `pag-6` (2 casi) e db verdi con il database, e2e web
«pagamenti» e «rimborsi» verdi. Aperto: rimborso tramite il partner pagoPA (storno) invece del
bonifico, numero di protocollo o mandato di pagamento collegato, valori iniziali da confermare;
tre e2e web estranei rossi alle 4 del mattino (SUB-7 «firmato sul foglio», bozza dell'orario,
giornata del docente), da rilanciare di giorno.

## 2026-11-09: avviso pagoPA stampabile e ricevuta (PAG-3)

Entrato: PAG-3. Avviso pagoPA stampabile (PDF A4 e JSON con codice QR `PAGOPA|002|…`) e ricevuta
del pagamento; la scuola come ente creditore in `/school/payment-settings` (DSGA e dirigente,
blocco in `/segreteria/pagamenti`); la famiglia apre l'avviso con il QR e scarica PDF e ricevuta.
Codificatore QR puro nel dominio, letto da un lettore vero. All'integrazione, dalla revisione: il
messaggio `creditor_missing` manda al blocco «La scuola sull’avviso pagoPA» in «Pagamenti» (non a
Parametri), e `cbillCode` e `creditorInfo` lasciati fuori in scrittura restano come sono (prima
diventavano `null`), con un caso nell'e2e. Test: dominio 12 nuovi, API 3 (PDF) + e2e PAG-3 (4
casi) + gruppo in criteria.e2e, db 2, web 2 + e2e «pagamenti» esteso e verde. Migrazioni 0253-0254
(quattro colonne di `schools` con vincolo di formato, `GRANT UPDATE`). Aperto: modello grafico
ufficiale pagoPA (logo, impaginazione), Data Matrix di Poste, cifra di controllo del codice
fiscale, chi scrive il creditore (DSGA e dirigente, da confermare), font incorporato nei PDF.

## 2026-11-09: PFP degli studenti-atleti (PLAN-8)

Entrato: PLAN-8. Tipo di piano `pfp` (versioni, approvazione del consiglio, firma della famiglia e
dello studente come il PFI), `student_athletes` (prefisso `ath`) con disciplina, livello della
scuola, tutor scolastico e tutor sportivo esterno senza accesso, `/studenti-atleti` come i tutorati
PFI con lo stato del PFP, motivo sportivo della giustificazione (`motive`) con deroga proposta al
coordinatore, scelte della scuola in Parametri (`GET/POST school/student-athlete-settings`). All'integrazione,
dalla revisione: i motivi del modulo della famiglia li dice l'API (`GET
students/:id/justification-motives?date=`, regola `sportMotivesOffered` del dominio), così la scelta
«motivo per tutti» vale anche nella webapp e un riconoscimento di un altro anno non offre un motivo
rifiutato; la webapp usa `JUSTIFICATION_MOTIVES` dei contratti invece di copie. Unione con
PLAN-4/5/6: lo studente firma e riceve l'avviso anche per il PFP (`sharedWithStudent` in
`planSigners`, `planAccess`, `planSignerRole`), `plan_sign_notice_kinds` parte con `pfp` per le
scuole nuove, il referente per l'inclusione riceve i promemoria solo di PEI e PDP. Corretto l'e2e
che chiamava `/today` invece di `/me/today`; client rigenerato. Migrazioni 0250-0252 (il valore
dell'enum in una migrazione sua). Test: dominio 744, db 227, API 869, web 19, client 15. E2e web non
lanciati (API non accesa sulla 3101). Aperto: firma del tutor sportivo, sezioni e livelli da
verificare con la nota dell'anno, motivi fissi `REASONS` del modulo da portare in un parametro,
scuole già create senza `pfp` tra i tipi avvisati.

## 2026-11-09: promemoria delle scadenze dei piani (PLAN-6)

Entrato: PLAN-6. `reminderDue`/`reminderRecipientsFor` nel dominio, tipo di notifica
`plan_deadline`, tabella `plan_deadline_reminders` (una volta per scadenza), `schools.plan_reminder_days`
(14) e `plan_reminder_to` (referente, coordinatore) in `GET`/`POST /school/plan-deadlines`,
`POST /plan-deadlines/reminders` (presidenza) e giro quotidiano del worker
(`apps/api/src/worker/plan-reminders.ts`); blocco «Promemoria delle scadenze dei piani» in Parametri.
All'integrazione, dalla revisione: il blocco del promemoria salva solo i suoi campi (le sei
scadenze in scrittura sono facoltative, lasciate fuori restano come sono: prima il blocco
riscriveva le scadenze lasciate al registro come MM-DD fisse); nel worker una scuola che fallisce
non ferma le altre (è nel log e si riprova il giorno dopo) e il giro dei promemoria ha il suo
`try`. Oggetto dell'email e testo della push da `NOTIFICATION_HEADLINES`, client rigenerato.
Migrazioni 0248-0249. Test: dominio 734, db 222 (`plan-deadline-reminders.test.ts`), API 860
(`plan-6.e2e.test.ts` senza skip, 3 casi), web +1 e2e (Parametri, non lanciato). Aperto: filtro per
plesso dei referenti, ora del giorno scelta dalla scuola, schermata dell'elenco `GET /plan-deadlines`.

## 2026-11-09: firma dello studente maggiorenne e presenti del GLO (PLAN-5)

Entrato: PLAN-5. Lo studente maggiorenne legge e firma ogni suo piano (`role: 'self'` in
`student_plan_signatures`); i genitori di un maggiorenne firmano se la scuola lo prevede
(`/school/plan-signature-settings`, blocco «Firma dei piani degli studenti maggiorenni» in
Parametri); `approval.presentMembers` dalle presenze della riunione, componenti senza account con
`qualification`. All'integrazione: l'avviso `plan_to_sign` di PLAN-4 segue `planSignerRole` (lo
studente maggiorenne è avvisato di ogni suo piano), voce «I miei piani» / «Il mio PFI» nel menu
dello studente (prima non c'era), data della seduta nel test API spostata a 30 giorni (il
preavviso del GLO è 5 giorni), client rigenerato. Migrazioni 0246-0247 (con il recupero di
`role = 'self'` sulle firme del PFI già prese). Test: dominio 731, db 219 (`plan-5.test.ts`), API
856 (`plan-5.e2e.test.ts` senza skip), web +2 e2e (Parametri, menu dello studente). Aperto:
schermata per aggiungere componenti a un organo, studente componente di diritto del GLO, firma su
carta dello studente maggiorenne senza account, presenti dell'approvazione letti dal vivo finché il
verbale non è approvato, e2e web con uno studente maggiorenne (la scuola di prova non ne ha).

## 2026-11-09: avviso alla famiglia di un documento da firmare (PLAN-4)

Entrato: PLAN-4. All'approvazione di una versione di PEI, PDP o PFI la notifica `plan_to_sign` va
a chi la firma (tutori che possono agire, lo studente per il suo PFI), solo l'id del documento e lo
studente; la scuola sceglie per quali tipi avvisare (`/school/plan-sign-notice-settings`, blocco
«Avviso dei documenti da firmare» in Parametri, scrive la presidenza). All'integrazione `sign()` usa
la stessa regola del dominio (`planSigners`) invece di una copia; la matrice delle preferenze sale a
26 (con `staff_certificate` di PERS-11); client rigenerato. Migrazioni 0244-0245. Test: dominio 725
(+3), db 215 (+1), API 851 (`plan-4.e2e.test.ts` senza skip, 2 casi); e2e web +1, verde in dev (fallivano, non toccati da questa scheda: SUB-7 per
`label-content-name-mismatch` su un pulsante delle supplenze e la bozza dell'orario di 4ª B). Aperto: avvisare a
ogni fase o solo alla prima; firma (e avviso) dello studente maggiorenne anche per PEI e PDP.

## 2026-11-09: segnatura di protocollo con i codici della scuola (PROT-7)

Entrato: PROT-7. Codice IPA, AOO e registro della scuola (`schools.protocol_*_code`,
`GET`/`POST /school/protocol-segnatura-settings`, scrivono dirigente e DSGA), vuoti all'inizio;
alla registrazione si copiano e si fissano sulla riga (`protocol_entries.segnatura_*`, tutti o
nessuno, senza `GRANT UPDATE`). `segnatura` e `segnaturaXml` nella registrazione e nel dettaglio,
solo il timbro negli elenchi, `GET protocol/entries/:id/segnatura.xml`; blocco «Segnatura di
protocollo» nella pagina del Protocollo. All'integrazione corretto il vincolo
`protocol_entries_segnatura_check`: con un codice solo il confronto con `null` lo lasciava passare
(ora vuole i tre codici non nulli). Migrazioni 0242-0243. Test: dominio 722 (+3), db 214 (+1 file e
+1 caso), API 849 (`prot-7.e2e.test.ts`, 5 casi); e2e web scritto ma non lanciato (API spenta sulla
3101). Aperto: XSD ufficiale dell'allegato 6; registrazioni di prima dei codici senza segnatura.

## 2026-11-09: incarichi validi nel giorno italiano, non in quello del server

Il controllo d'accesso (`school-context.guard.ts`, `client-token.guard.ts`) e due funzioni SQL
(`registro_memberships_of`, `registro_guardians_without_first_access`) usavano `current_date`, che è
UTC: fra mezzanotte e l'una (le due d'estate) un incarico finito ieri valeva ancora e uno che inizia
oggi no. Ora usano il giorno di Europe/Rome (migrazione 0241). Lo aveva fatto emergere
`grant-roles.e2e.test.ts` dopo mezzanotte, che aveva bloccato l'integrazione di PROT-5.

## 2026-11-08: `publiccode.yml` completo e controllato (PUB-1)

Entrato in parte: PUB-1. `publiccode.yml` completo (standard 0.4 con estensione it 1.0,
descrizioni it/en, categorie valide al posto di `school-management`, dipendenze, `it.piattaforme`)
e `pnpm publiccode:check` in coda a `pnpm check` (`scripts/check-publiccode.mjs`, senza rete né
dipendenze; i `TODO` sono avvisi); procedura in `docs/releasing.md`. Test: 14 in
`scripts/check-publiccode.test.mjs`, ora dentro `pnpm test`; lo script gira anche da un percorso
con spazi. Nessuna migrazione. Aperti (umano): repository pubblico e `TODO` di url e contatti,
validatore ufficiale, iscrizione al catalogo, titolare e codice IPA, categorie da confrontare con
la lista ufficiale.

## 2026-11-08: client TypeScript generato dall'OpenAPI (CLI-1)

Entrato: CLI-1. `packages/client`, client TypeScript generato dall'OpenAPI (504 operazioni, 270
corpi e 109 parametri di query ora descritti dagli schemi zod); `pnpm --filter @registro/client
generate` senza database; gli allegati si caricano come byte (application/octet-stream, `Blob` o
`Uint8Array` nel client). Test: aggiornamento di `paths.ts` senza database, 15 test del client,
e2e `apps/api/src/common/cli-1.e2e.test.ts` contro l'API di test. Nessuna migrazione. Aperti: 250
POST e 22 GET senza risposta descritta (`unknown` nel client), rotte di better-auth fuori
dall'OpenAPI, pubblicazione su npm, conflitti di `paths.ts` tra schede parallele.

## 2026-11-08: Dockerfile di produzione (OPS-1)

Entrato: OPS-1. Dockerfile di produzione per api (con worker e migrazioni) e web (Next.js
standalone), utente `node`, healthcheck; `docker/compose.production.yml` con ClamAV per
l'installazione in proprio (Postgres pronto solo via TCP, l'API aspetta ClamAV sano);
`pnpm docker:check` in `pnpm check`; `docs/deploy.md` riscritto. Nessuna migrazione. Provato il
9/11 con Docker vero: le due immagini si costruiscono, girano come uid 1000, la web risponde 200 e
l'API `/health` con il database di sviluppo. Aperti: immagine api da 1,25 GB (`pnpm deploy`),
digest delle immagini di base, un'immagine web per indirizzo dell'API, ricetta Coolify da
confermare, file committati in `apps/web/storage/`.

## 2026-11-08: valutazione d'impatto del rischio di dispersione (STAT-1)

Entrato: STAT-1. Valutazione d'impatto (`docs/compliance/dpia-rischio-dispersione.md`, da firmare
dalla scuola con il DPO) e scelta della scuola su chi vede i segnali (`schools.risk_dropout_audience`,
`dropoutAudience` in `/school/risk-settings`: docenti della classe, coordinatore, presidenza,
nessuno); `shown` in `GET classes/:id/statistics/risk`, `dropoutShown` in `GET statistics/school`;
blocco «Assenze e rischio di abbandono» con il nuovo campo. Migrazioni 0239 (colonna con vincolo) e
0240 (grant). `pnpm check` verde con il database: dominio 719, db 210, api 838, web 19 (e2e
`stat-1.e2e.test.ts`: 7). Aperto: l'e2e Playwright nuovo di `admin.e2e.ts` (API sulla 3101 spenta),
registrare le letture dei segnali, informativa a studenti e famiglie.

## 2026-11-08: presenze del personale ATA (PERS-13)

Entrato: PERS-13. Orario di servizio a turni e rientri (DSGA), badge, timbrature dal foglio firme,
dal file o dall'API del rilevatore o a mano con motivo (la scuola sceglie foglio, rilevatore o
entrambi, franchigia, straordinario minimo e a blocchi, chiusure libere:
`/school/staff-attendance-settings`); il mese si calcola nel dominio (`attendanceDay`, compensando
il giorno), si chiude nella banca delle ore (`owed`/`recovered`) e si riapre annullando i
movimenti; riposo compensativo dallo sportello dal credito. Schermata `/segreteria/presenze`,
blocco «Le mie presenze» in `/personale`. Migrazioni 0237 (cinque tabelle, cinque colonne di
`schools`) e 0238 (RLS, grant, trigger di annullamento e richiesta decisa una volta). Dalla
revisione: il riposo lo decide chi decide le domande dello sportello (CONF-1 e deleghe, non più una
lista fissa), e non si chiede né si concede in un mese chiuso; `lastDayOfMonth` e `MonthSchema`
riusati da `extra-hours`. `pnpm check` verde con il database: dominio 715, db 210, api 830, web 19
(e2e PERS-13: 8, passa solo dopo il 31/10/2026). Aperto: e2e Playwright di `/segreteria/presenze`,
formati dei rilevatori, driver dal cloud, token per i rilevatori, foglio firme stampabile, assenze
a ore.

## 2026-11-08: registro di protocollo di emergenza (PROT-5)

Entrato: PROT-5 (DPR 445/2000, art. 63). Due tabelle nuove (`protocol_emergency_registers`,
`protocol_emergency_entries`) e `protocol_entries.emergency_entry_id` (migrazioni 0235 schema, 0236
RLS, grant e due trigger: un registro chiuso non si riapre né si richiude, in un registro chiuso non
si registra più); `/protocol/emergency-registers` apre, registra e alla chiusura riporta in ordine
nel protocollo ordinario; prefisso, numerazione (anno o registro) e chi autorizza sono parametri
della scuola (`POST school/emergency-protocol-settings`, blocco in «Parametri»); blocco «Registro di
emergenza» in `/segreteria/protocollo`, i pulsanti per aprire e chiudere seguono chi la scuola ha
scelto. Dalla revisione: `endedAt` della chiusura facoltativo (adesso se manca), così il ruolo si
controlla prima. `pnpm check` verde con il database (salvo il test del passaggio del dirigente,
vedi `docs/known-issues.md`): dominio 697, db 205, api 815, web 17; Playwright dei due test PROT-5
verde in dev. Aperto: annullare una registrazione di emergenza prima della chiusura, allegati e
riservatezza nel registro di emergenza, colonna del numero di emergenza nel CSV giornaliero,
stampa del registro su carta.

## 2026-11-08: registro giornaliero di protocollo in conservazione (PROT-1)

Entrato: PROT-1. `POST protocol/preservations` (un giorno passato, una volta:
`register_day_not_over`, 409 `already_exists`), `…/:id/retry`, `GET protocol/preservations`, `GET
…/due` (giorni da inviare con scadenza); tabella `protocol_preservations` (migrazioni 0233 tabella e
colonne, 0234 RLS, grant e trigger che rende definitivo un invio `sent`); `PreservationGateway` con
il solo driver finto (`PRESERVATION_DRIVER`, `none` in produzione); versamento a mano con
`packageId` e l'impronta del file versato (`sha256_required`, `sha256_mismatch`); parametri della
scuola `GET/POST /school/preservation-settings` (modo, giorni vuoti, giorni lavorativi, sabato) con
il blocco in Parametri e il blocco «Conservazione» nel Protocollo; la scadenza salta il santo
patrono e le chiusure del calendario. Dalla revisione: nessuna riscrittura di un invio riuscito
(`delivery_in_progress`, aggiornamenti con condizione, trigger), il toast dice il rifiuto del
conservatore, «Invia di nuovo» solo per i rifiutati. `pnpm check` verde con il database: dominio
694, db 201, api 808 (`prot-1.e2e.test.ts` 6), web 17; Playwright dei due test PROT-1 verde in dev.
Aperto: il conservatore vero, l'invio automatico dal worker ([PROT-9](tasks/PROT-9.md)), il
pacchetto con i metadati AgID, «Da verificare» in `docs/decisions.md`. Fuori da PROT-1, falliscono
in dev come prima: Playwright SUB-7 «firmato sul foglio» (accessibilità), «bozza dell'orario»,
`teacher.e2e.ts` «trova la sua giornata».

## 2026-11-08: presenze per punto all'ordine del giorno (DEL-2)

Entrato: DEL-2. Due colonne su `meeting_attendance` (`left_before_agenda_item_id`,
`arrived_at_agenda_item_id`, stessa scuola, solo per un presente); la delibera conta numero legale e
votanti con i presenti al suo punto (`presentCountAtItem`); `agenda[].presentCount` in
`GET body-meetings/:id`; la bozza del verbale dice «X esce prima del punto N» ed «entra al punto
N»; colonne «Entra al punto»/«Esce prima del punto» nella seduta (con almeno due punti). Errori
`movement_needs_present`, `left_before_first_item`, `arrived_at_first_item`,
`left_before_arriving`, `agenda_item_not_in_meeting`. Migrazioni 0231 (colonne, chiavi, controllo)
e 0232 (grant di UPDATE). `pnpm check` verde con il database; `del-2.e2e.test.ts` 5 casi, anche
`agenda_item_not_in_meeting` con un punto di un'altra seduta. Aperto: Playwright `admin.e2e.ts`
(colonna nuova) non rilanciato, API di sviluppo spenta; chi esce e rientra più volte non è
rappresentato; «Da verificare» in `docs/decisions.md`.

## 2026-11-08: votazione segreta delle delibere (DEL-1)

Entrato: DEL-1. `voting` `open`|`secret` sulla delibera con schede bianche e nulle, niente voto
del presidente nel segreto (`chair_vote_not_allowed`) e parità respinta; un voto palese con schede
è rifiutato (`ballots_not_allowed`); riga del verbale «a scrutinio segreto» e atto all'albo con
«A scrutinio segreto» e le schede (`deliberationVotesLine`); `blankBallotsRule` della scuola in
`deliberation-settings` e nel blocco «Organi collegiali» di Parametri; campo «Votazione» nel modulo
della delibera. Migrazioni 0229 (tipo `voting_mode`, colonne e controlli riscritti) e 0230
(grant di `blank_ballots_rule`). `pnpm check` verde con il database: dominio 686, db 198, api 793
(`del-1.e2e.test.ts` 4). Aperto: Playwright `admin.e2e.ts` (delibera) non rilanciato, API di
sviluppo spenta; «Da verificare» in `docs/decisions.md` (quando il voto è segreto, schede bianche,
limite per tipo di organo).

## 2026-11-08: prenotazioni settimanali, approvazione e aule nell'orario (RES-1)

Entrato: RES-1. Prenotazioni settimanali tutto o niente (`repeat: { every: 'week', until }`, una
riga per settimana con lo stesso `series_id`, stessa ora anche col cambio dell'ora legale), risorse
con approvazione (`pending` → `approved`, rifiuto = annullamento con motivo, `GET
resource-bookings/pending`), aule nell'orario (`timetable_entries.resource_id`) che bloccano le
prenotazioni con le campanelle del plesso della classe, due classi nella stessa aula rifiutate
(422 `resource_double_booked`), regole della scuola in `GET/POST school/booking-settings` con il
blocco «Regole delle prenotazioni» in Prenotazioni. Migrazioni 0227 (colonne) e 0228 (grant e
trigger dell'approvazione). `pnpm check` verde con il database: dominio 681, db 198, api 788
(`res-1.e2e.test.ts` 8), web 17; Playwright «statistiche, prenotazioni, libri e competenze» verde
in dev. Aperto: le settimane non saltano i giorni di chiusura, nessuna notifica di approvazione o
rifiuto, l'ora dell'orario in un'aula non guarda le prenotazioni già fatte, nessuna colonna
dell'aula nell'import CSV né nella schermata dell'orario, annullare una serie intera, «Da
verificare» chi approva in `docs/decisions.md`. Fuori da RES-1, falliscono in dev (data di
domenica e stato del database di sviluppo): Playwright SUB-7 «firmato sul foglio» (accessibilità),
«bozza dell'orario», `teacher.e2e.ts` «trova la sua giornata».

## 2026-11-08: notifiche push con Web Push (NOT-3)

Entrato: NOT-3. Notifiche push con Web Push senza dipendenze (RFC 8291 provata con l'esempio
dell'RFC, VAPID RFC 8292), browser in `push_subscriptions` (`/me/push-subscriptions`), solo verso
i servizi push noti, testo scelto dalla scuola (`GET/POST school/push-settings`, default il tipo di
novità), `apps/web/public/sw.js` e attivazione dalla pagina Notifiche. Migrazioni 0225 (tabella e
`schools.push_detail`) e 0226 (RLS e grant); corretto il check della chiusura, che lasciava passare
una chiusura senza motivo. `pnpm check` verde con il database: dominio 676, db 197
(`push-subscriptions.test.ts`), api 778 (`push.e2e.test.ts` 5), web 17. Aperto: Playwright
«parametri: … notifica push» da rilanciare (API sulla 3101 spenta), prova su un telefono vero
(Android e iPhone con l'app sulla Home), default del testo e informativa «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: libri adottati sulla pagina pubblica e CSV delle adozioni (TXT-4)

Entrato: TXT-4. Libri adottati per classe sulla pagina pubblica (`/scuole/[codice]/libri`,
`GET /public/schools/:codice/textbooks`) e CSV delle adozioni (`GET textbook-adoptions/export`);
scelte della scuola in Parametri (pubblicare, prezzi, consigliati, separatore). Migrazioni 0223
(4 colonne su `schools` e check) e 0224 (grant di colonna). `pnpm check` verde con il database:
dominio 674, db 195 (`textbook-publication.test.ts`), api 759 (`txt-4.e2e.test.ts` 3), web 16;
Playwright «libri di testo: la presidenza sceglie cosa pubblicare» verde in dev. Aperto: il
tracciato AIE da verificare, «da acquistare» uguale a «obbligatorio», pubblicazione attiva
all'inizio da confermare; «Da verificare» in `docs/decisions.md`.

## 2026-11-08: comodato d'uso dei libri e contributi (TXT-3)

Entrato: TXT-3. Copie della scuola (ISBN, inventario, stato), domande delle famiglie in graduatoria
con i criteri della scuola nel suo ordine (`GET/POST school/textbook-loan-settings`: criteri, soglia
ISEE, domanda senza ISEE `exclude` o `last`, giorno di restituzione), consegne solo su una domanda
accolta dello stesso anno, restituzioni con lo stato della copia, contributi e buoni libri per
studente; la domanda la presenta la famiglia, lo studente maggiorenne o la segreteria, e lo studente
minorenne non vede l'ISEE della famiglia. Webapp: `/libri/comodato` per la segreteria (blocco dei
criteri per la presidenza), `/famiglia/[sid]/comodato` per famiglia e studente. Quattro tabelle
(`textbook_copies`, `textbook_loan_requests`, `textbook_loans`, `textbook_aids`) e quattro colonne di
`schools`: migrazioni 0221-0222. `pnpm check` verde con il database (`txt-3.e2e.test.ts` 7,
`textbook-loans.test.ts` con RLS). Aperto: nessun Playwright delle due schermate, nessun
risarcimento di una copia persa, nessuna notifica alla famiglia; «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: i libri dello studente e della classe (TXT-2)

Entrato: TXT-2. `GET students/:id/textbooks` con totali di obbligatori e consigliati, formato e
collegamento digitale sull'adozione (`POST textbook-adoptions/:id/digital-link`, anche dopo la
delibera: la guardia della decisione lascia cambiare solo `digital_url`); codici di attivazione solo
per studente e famiglia (`textbook_activation_codes`, `tac`), anche per chi è personale e genitore
entrato con SPID; con i codici spenti si possono ancora togliere; scelte della scuola in
`/school/textbook-list-settings`. Webapp: pagine `famiglia/[sid]/libri` e `classi/[id]/libri`,
aperta dall'ora di lezione; collegamento nella proposta e finestra «Collegamento» in Libri; blocco
«Libri di testo per studenti e famiglie» in Parametri. Migrazioni 0219-0220. `pnpm check` verde con
il database (dominio 664, db 189, api 743, web 16; `student-books.e2e.test.ts` 6). Aperto: nessun
Playwright «la famiglia salva il codice»; chi decide le due scelte e privacy dei codici «Da
verificare» in `docs/decisions.md`.

## 2026-11-08: formato dei libri e tetto di spesa per formato (TXT-1)

Entrato: TXT-1. Formato di ogni adozione (`textbook_format`: `print_with_digital` all'inizio,
`mixed`, `digital`); tetto ridotto per formato con le riduzioni della scuola (10% e 30% all'inizio,
gruppo `TEXTBOOK_CAPS`); `GET textbook-adoptions/costs` con indirizzo, tetto di base e applicato,
sforamento ed esito, e `costs.csv` da allegare alla delibera; delibera motivata del collegio per
anno di corso e indirizzo (`textbook_cap_motivations`, `tbm`, annullabile con motivo), collegata
alla delibera. Webapp: formato nella proposta (prezzo obbligatorio), prospetto per anno e indirizzo
in Libri, blocco «Libri di testo: tetti di spesa» in Parametri. Migrazioni 0217-0218. `pnpm check`
verde con il database (`textbooks.test.ts` del db e `textbooks.e2e.test.ts` compresi; dominio 660,
db 188, api 737, web 16). Aperto: tetti per indirizzo, nessun allegato della delibera, prezzo
ancora facoltativo nell'API, formato non modificabile dopo la proposta; «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: organigramma pubblico in Amministrazione trasparente (ORG-2)

Entrato: ORG-2. `organigram` in `GET public/schools/:codice/transparency` (solo nomi e incarichi,
mai id, recapiti o date), scelto dalla presidenza (`GET`/`POST school/public-organigram-settings`:
pubblicato sì/no, dirigenza, tipi di incarico, sezione; spento all'inizio), blocco «Organigramma
pubblico» in `/organigramma` e tabella nella sezione scelta della pagina pubblica; dominio
`publicOrganigram`, `schoolYearOn` (+5 test). Quattro colonne su `schools`, migrazioni 0215-0216.
`pnpm check` verde con il database (`org-2.e2e.test.ts`, `organization.e2e.test.ts`,
`transparency-expiry.e2e.test.ts`, `public-access.e2e.test.ts` compresi). Aperto: Playwright
«organigramma: la presidenza lo pubblica» da lanciare, coordinatori, dipartimenti e commissioni non
pubblicati, collegamento alla nomina con COMP-2; «Da verificare» in `docs/decisions.md`.

## 2026-11-08: rendiconto precompilato dal registro (COMP-4)

Entrato: COMP-4. `GET appointments/:id/suggested-report` (ore e date da corsi di recupero,
sportelli e potenziamenti, PCTO da tutor, ore eccedenti di supplenza; `overAppointed` oltre la
nomina), fonti scelte voce per voce (`POST compensation/lines/:id/report-sources`, in `audit_log`)
e arrotondamento della scuola (`/school/compensation-report-settings`); «Rendiconta» parte
compilato, MOF con «Ore dal registro» e il blocco «Rendiconti proposti dal registro». Due colonne,
migrazioni 0213-0214. `pnpm check` verde con il database (`suggested-report.e2e.test.ts` e
`report-sources.test.ts` compresi; dominio 652, db 186, api 729, web 15). Aperto: nessun e2e web di
MOF e nomine, la finestra di nuova voce non mostra ancora le fonti, «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: ore eccedenti e attività aggiuntive (PERS-14)

Entrato: PERS-14. Ore eccedenti e attività aggiuntive per docente e mese dagli atti (supplenze
firmate non a recupero né anticipazioni, incontri di corsi e sportelli; annullati esclusi),
`GET staff-extra-hours` e `/csv`, regola della scuola `POST /school/extra-hours-settings` (tipi di
corso, ora o minuti), schermata `/segreteria/personale/ore-eccedenti`. Due colonne su `schools`,
migrazioni 0211-0212. `pnpm check` verde con il database (`extra-hours.e2e.test.ts` e
`criteria.e2e.test.ts` compresi; dominio 644, db 184, api 723, web 14). Aperto: vista del docente
in `/personale`, COMP-4 può usare lo stesso conteggio, recupero parziale e anticipazioni non
contano, nessun e2e web.

## 2026-11-08: decreti di assenza e conteggi per tipo di contratto (PERS-12)

Entrato: PERS-12. Decreti di assenza (`staff_decrees`, `dcr_`: PDF protocollato in uscita,
riservato al richiedente, nel fascicolo; `POST /staff-requests/:id/decree`, `GET …/decree/pdf`,
`GET staff-requests/decrees/to-issue`) e conteggi per tipo di contratto nel saldo (comporto, fasce
di retribuzione, primi giorni trattenuti, giorni non retribuiti, ferie e anzianità perse) con le
regole della scuola in `/school/staff-absence-settings` e il blocco in «Parametri»; saldo visibile
in `/personale` e nel fascicolo. All'integrazione: le richieste `certificate` (PERS-11) escluse da
conteggi e decreti; la schermata mostra fino a sei fasce, sempre una vuota in più. Migrazioni
0209-0210. `pnpm check` verde con il database (suite RLS `staff-decrees.test.ts` e
`pers-12.e2e.test.ts` comprese; dominio 637, db 184, api 718, web 14). Aperto: firma digitale del decreto e numero di
protocollo nel testo, rettifica di un decreto, assenze inserite senza domanda non contate, PDF
orfano se la transazione fallisce, nessun e2e web.

## 2026-11-08: certificati di servizio e dichiarazioni del personale (PERS-11)

Entrato: PERS-11. Dal fascicolo la segreteria del personale rilascia il certificato di servizio
(periodi dalla storia dello stato giuridico) e le dichiarazioni dai modelli della scuola
(`staff_certificates`, `scf_`): PDF informatico con impronta SHA-256 o su carta da firmare, come
sceglie la scuola (`STAFF_CERTIFICATES`, `schools.staff_certificate_policy`,
`GET`/`POST /school/staff-certificate-settings`, blocco in Parametri); protocollo in uscita
riservato, fascicolo personale, notifica `staff_certificate`. Tipo `certificate` dello sportello,
evaso dalla segreteria («Certificati richiesti» in `/segreteria/personale`). All'integrazione: il
dirigente può chiedere un certificato; «ha prestato servizio» se l'ultimo periodo è finito;
`staff_requests_absence_check` ammette una richiesta `certificate` accolta senza assenza.
Migrazioni 0206-0208. `pnpm check` verde con il database (dominio 626, db 181, api 711, web 14).
Aperto: annullare il certificato non annulla il protocollo; il PDF di un certificato annullato si
scarica senza la scritta «annullato»; nessun e2e web; nessuna firma PAdES dal registro; e2e web di
`admin.e2e.ts` da rilanciare dopo aver riavviato l'API di sviluppo (la 3101 serve un `dist` delle
19:54, di prima di SUB-8: 10 fallimenti tutti di schede di questo giro).

## 2026-11-08: graduatorie d'istituto e convocazioni dei supplenti (PERS-9)

Entrato: PERS-9. Importazione delle graduatorie d'istituto con anteprima, tutto o niente
(`hiring_ranking_entries`, le righe vecchie si annullano); posti (`hiring_posts`,
`hiring_post_classes`) e convocazioni in ordine di fascia e posizione con le regole della scuola
(`GET`/`POST /school/hiring-settings`); email dal worker senza il motivo del posto
(`registro_schools_with_pending_convocations()`); risposte registrate una volta: l'accettazione crea
o ritrova l'account con invito, contratto in `staff_contracts`, protocollo riservato VII.1 nel
fascicolo e cattedre. Schermata `/segreteria/convocazioni`. All'integrazione: membership scaduta
allargata al nuovo posto, nessuna riconvocazione per lo stesso posto dopo una nuova importazione
(per codice fiscale), ritiro sotto il lucchetto del posto e mai di una convocazione accettata
(trigger). Migrazioni 0204-0205. Test: dominio 10, db 5, API e2e 6 + 1, `criteria.e2e.test.ts`
con `hiring-settings`; `pnpm check` verde con il database (dominio 613, db 177, api 697).
Aperto: formato SIDI; e2e web «convocazioni» da lanciare con API riavviata; precedenze e riserve, completamenti d'orario, effetti della rinuncia e della
mancata risposta; un'email può partire dopo una risposta già registrata se il worker non è passato;
riga `segreteria/*` di `apps/web/AGENTS.md` non aggiornata.

## 2026-11-08: rinuncia formale ai corsi di recupero (REC-2)

Entrato: REC-2. `POST scrutiny-debts/:id/opt-out` (genitore, studente maggiorenne se la scuola lo
ammette, segreteria su carta), `POST recovery-opt-outs/:id/cancel`; `optedOut` nei candidati del
corso e in `GET students/:id/debts`; iscrizione rifiutata con `debt_opted_out`. Parametri
`GET`/`POST school/recovery-opt-out-settings` (maggiorenne, termine in giorni). Web: carenze con la
dichiarazione in `famiglia/[sid]/corsi` («Ritira» solo per chi l'ha presentata), rinunce e
registrazione su carta in `recupero`, blocco in «Parametri della scuola». All'integrazione: la
famiglia dichiara solo con la data di oggi e il termine si conta su quel giorno
(`declared_on_not_allowed`); solo la segreteria mette una data passata. Tabella `recovery_opt_outs`
e due colonne di `schools`, migrazioni 0202-0203. `pnpm check` verde con il database (dominio 603,
db 172, api 687), `rec-2.e2e.test.ts` (5 casi) e `packages/db/src/recovery-opt-outs.test.ts` (3)
verdi.
Aperto: nessuna notifica quando la famiglia dichiara; una dichiarazione non ritira lo studente già
iscritto al corso; forma della dichiarazione (O.M. 92/2007, art. 7) da verificare.

## 2026-11-08: monte ore personale dello studente (TT-2)

Entrato: TT-2. Monte ore personale dello studente (`student_annual_minutes`, `POST/GET
students/:id/annual-minutes`, annullamento), limite delle assenze calcolato su di esso
(`validity.annualMinutesSource`), motivi ammessi e atto obbligatorio scelti dalla scuola (`GET`/`POST
school/personal-minutes-settings`); blocchi in «Parametri della scuola» e nella scheda dello studente
della segreteria. All'integrazione: anche la quota delle assenze delle statistiche di classe
(`share`) e del rischio di dispersione (`absenceShare`) si calcolano sul monte ore personale (nuovo
caso nell'e2e TT-2). 5 test di dominio nuovi, `tt-2.e2e.test.ts` (6 casi) e
`packages/db/src/student-annual-minutes.test.ts` (3) verdi con il database; `pnpm check` verde
(dominio 598, db 169, api 681). Migrazioni 0200-0201.
Aperto: quali motivi riducono il monte ore per legge; nessun e2e web dei due blocchi; se la lettura
dell'elenco (motivo e atto, possibili dati di salute) vada in `audit_log`.

## 2026-11-08: lezioni contemporanee fra classi nel generatore (ORA-6)

Entrato: ORA-6. Motore: insiemi `parallel` di lezioni di classi diverse, riempiti nelle ore comuni,
mossa che sposta il gruppo intero, regola rigida `parallel_apart`, docente condiviso contato una
volta; `prepareSolverInput` unisce le cattedre dello stesso gruppo di studio e materia e i gruppi
della scuola (`timetable_parallel_sets`, API `POST timetable-generator/parallel-sets`, `…/:id`,
`…/:id/archive`; blocco «Lezioni contemporanee»); lo scambio a mano sposta il gruppo.
All'integrazione: una compresenza salvata senza il gruppo di studio della sua cattedra curricolare
(o il contrario) la ritrova ancora, se nella classe c'è una sola cattedra curricolare di quella
materia (prima di ORA-6 bastavano classe e materia; nuovo test del dominio). Migrazioni 0198-0199.
`pnpm check` verde con il database (dominio 593, db 166, api 674); `ora-6.e2e.test.ts` (4) e
`packages/db/src/timetable-planning.test.ts` (7) verdi.
Aperto: e2e web «lezioni contemporanee» di `admin.e2e.ts` non verificato: l'API di sviluppo sulla
3101 serve un `dist` vecchio (anche `my-wishes` di ORA-5 risponde 404; falliscono 8 e2e, tutti su
rotte nuove), va riavviata e rilanciata la suite. Cattedre con compresenza nei gruppi,
articolazioni con ore diverse, un'aula per lezione unita: in `docs/tasks/ORA-6.md`.

## 2026-11-08: desiderata dei docenti dal registro (ORA-5)

Entrato: ORA-5. Il docente scrive i desiderata da `/personale/desiderata` (`GET`/`POST
timetable-generator/my-wishes`) se la scuola li accoglie ed entro la sua scadenza; regole della
scuola in `timetable_settings` (`wishes_deadline`, `wish_kinds`, `wishes_min_free_days`) nella
«Settimana» del generatore; esito per desiderata con il motivo (`packages/domain/src/timetable-wishes.ts`)
sull'orario pubblicato e in ogni bozza, con «accolti N su M» nell'elenco delle bozze.
All'integrazione: la segreteria salva le condizioni di un docente anche se la scuola ha stretto le
regole dopo i desiderata già scritti (si controllano solo quelli cambiati; caso in
`ora-5.e2e.test.ts`); a finestra chiusa la pagina dice «Si scrivevano fino al …». Migrazioni
0196-0197. `pnpm check` verde con il database (api 670); `ora-5.e2e.test.ts` (7) e
`packages/db/src/timetable-planning.test.ts` verdi.
Aperto: e2e web «desiderata per l’orario» di `teacher.e2e.ts` non verificato: l'API di sviluppo
sulla 3101 non si è riavviata dopo la build (`my-wishes` risponde 404), va riavviata e rilanciato
con `admin.e2e.ts`. Nessuna notifica al docente quando si apre o si chiude la finestra o quando l'orario è
pubblicato (potrebbe usare le notifiche dello sportello, PERS-1); «Da verificare» in `docs/decisions.md`.

## 2026-11-08: supplenze, quello che SUB-6 aveva lasciato aperto (SUB-8)

Entrato: SUB-8. Avviso alle famiglie quando l'ultima entrata o uscita della classe si annulla
(`classChangeCancelledNotice`, anche per l'uscita di un anticipo annullato, con l'avviso nei
dettagli di `substitution.cancel`), avviso anche da `POST class-events`, ora dell'avviso calcolata
sull'orario della classe (`classChangeHour`); chi anticipa firma la propria materia o come supplente
(scelta della scuola `anticipationSignature`, colonna `schools.cover_anticipation_signature`, blocco
«Ore senza supplente»). All'integrazione: l'avviso «annullata» si ritira quando la classe riceve di
nuovo un'entrata o un'uscita quel giorno (resta un solo avviso valido, caso in `sub-8.e2e.test.ts`).
Migrazioni 0194-0195. `pnpm check` verde con il database (dominio 569, db 164, api 662, web 14);
`sub-8.e2e.test.ts` e `sub-6.e2e.test.ts` verdi.
Aperto: e2e web di `admin.e2e.ts` non verificati: l'API di sviluppo sulla 3101 (`nest start
--watch`) serviva un `dist` vecchio, senza i campi di SUB-7, e i test delle supplenze falliscono per
«Risposta del registro non valida»; va riavviata e rilanciato `admin.e2e.ts`. Da verificare con un
DS la firma della materia dell'assente in `own_subject`; restano all'umano permessi firmati per
l'uscita decisa la mattina e presenze dei singoli con l'entrata o l'uscita della classe.

## 2026-11-08: supplenze ibride tra registro e foglio firme (SUB-7)

Entrato: SUB-7. La scuola sceglie registro, foglio o tutti e due per presa visione e firma
dell'ora (`/school/substitution-signature-settings`, blocco «Firme delle supplenze», `both`
all'inizio); «firmato sul foglio» segnato e annullabile con motivo da segreteria e presidenza
(`POST substitutions/:id/paper-signature`, `…/cancel`); `progress` in `/me/substitutions`, nelle
supplenze di classe e nel cruscotto; il foglio segna le firme già fatte o diventa l'elenco per la
portineria; scansione del foglio del giorno (`substitution_sheets`, allegati `substitution_sheet`).
All'integrazione: la segreteria vede la voce «Supplenze» e lì solo le supplenze del giorno (il
cruscotto resta della presidenza); `sheetSignatures` anche in `GET substitution-sheets`. Prefissi
nuovi `sbp`, `sbs`. Migrazioni 0192-0193. `pnpm check` verde con il database (dominio 563, db 164,
api 657, web 14); `sub-7.e2e.test.ts` (7), `substitution-signatures.test.ts` (4),
`criteria.e2e.test.ts` verdi.
Aperto: e2e web di `admin.e2e.ts` (scelte delle firme e segreteria che segna il foglio) scritti ma
non lanciati (API di sviluppo spenta); la notifica `substitution` non dice dove firmare; gli altri
flussi con un foglio (uscite, permessi, circolari) vogliono le loro schede; «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: lo studente maggiorenne sceglie che cosa vedono i genitori (FAM-1)

Entrato: FAM-1. Lo studente maggiorenne sceglie per voce (registro, comunicazioni) che cosa vedono
i genitori; `adult_student_consents` (vale l'ultima, solo in aggiunta), `GET`/`POST
students/:id/guardian-consent` (`not_your_student`, `student_not_of_age`, `consent_not_offered`),
`studentConsent` in `GET students/:id/guardians`, parametro della scuola `adult_students_choose`
(sì all'inizio) in Parametri › Studenti maggiorenni, pagina `famiglia/[sid]/genitori`, scelta in
vigore nella scheda dello studente della segreteria. Prefisso nuovo `acs`. Migrazioni 0190-0191.
`pnpm check` verde con il database (dominio 556, db 160, api 649, web 12); `fam-1.e2e.test.ts` (6),
`adult-student-consents.test.ts` (3), `families.e2e.test.ts`, `deliver.e2e.test.ts` verdi; e2e web
in dev 60 su 60 (corretto anche l'e2e del blocco «Tabellone alle famiglie» di SCR-3, che passava le
etichette invece dei valori a `pick`).
Aperto: la segreteria vede solo la scelta in vigore (lo storico è nell'API, non in web); nessuna
notifica ai genitori quando lo studente cambia scelta (da decidere); «Da verificare» in
`docs/decisions.md`.

## 2026-11-08: tabellone pubblicato alle famiglie (SCR-3)

Entrato: SCR-3. `POST scrutinies/:id/publish` (una volta, scrutinio finale chiuso, chi presiede il
consiglio; chi e quando in `scrutinies.published_at`/`published_by`, trigger
`registro_guard_tabellone_publish` contro una seconda pubblicazione, riga in `audit_log`),
`GET classes/:id/published-outcomes` (solo nome ed esito, mai voti, medie, crediti o carenze; 404
`outcomes_not_published` se non pubblicato o fuori dai giorni di visibilità), `publishedAt` in
`GET scrutinies/:id/board`; scelte della scuola in `/school/tabellone-settings` (giudizio sospeso
`shown`\|`pending`, giorni di pubblicazione, all'inizio senza limite) con il blocco «Tabellone alle
famiglie» in Parametri; pulsante «Pubblica alle famiglie» negli Esiti e «Tabellone della classe» in
`/famiglia/[sid]/pagelle`; dominio `publishedOutcome`/`tabelloneVisible` (+7 test). Migrazioni
0188-0189. `pnpm check` verde con il database: dominio 554, db 157, api 643, web 12; specifica
`scr-3.e2e.test.ts` (4) e `packages/db/src/tabellone.test.ts` (2) verdi.
Aperto: e2e web del blocco «Tabellone alle famiglie» da rilanciare (API dev spenta all'integrazione);
nessuna notifica alle famiglie alla pubblicazione; dopo il passaggio di classe il tabellone dell'anno
prima non si raggiunge più da `/famiglia/[sid]/pagelle`; «Da verificare» in `docs/decisions.md`.

## 2026-11-08: giudizi di religione e dell'attività alternativa (SCR-2)

Entrato: SCR-2. `POST scrutinies/:id/religion-judgements` (docente di religione della classe per
chi si avvale dell'IRC, docente del gruppo `religion_alternative` per l'attività alternativa, o la
presidenza; un giudizio della scala, mai un numero, fuori dalla media e congelato con lo scrutinio),
`religion` per studente in `GET scrutinies/:id`, scala per scuola (`schools.religion_judgement_scale`,
`GET/POST school/religion-judgement-settings`, blocco in Parametri), colonna «Religione o
alternativa» nel tabellone; dominio `religionJudgementKind`, `judgementInScale`, `checkJudgementScale`;
le cattedre sui gruppi dell'attività alternativa non sono più materie a voto. Correzioni
dell'integrazione: chi scrive deve avere la classe prima di ogni ricerca sullo studente, così un
docente di un'altra classe riceve sempre 403 `not_your_class` e non scopre chi si avvale dell'IRC
(e2e nuovo); il vincolo `scrutiny_students_religion_check` lasciava passare un giudizio senza tipo
(NULL nel CHECK), ora no. Migrazioni 0186-0187. `pnpm check` verde: dominio 548, db 155, api 637,
web 12; e2e web del blocco in Parametri e del telefono verdi in dev.
Aperto: il giudizio non è ancora nella pagella né nel PDF; la chiusura non lo richiede.

## 2026-11-08: ricalcolo delle proposte dello scrutinio (SCR-1)

Entrato: SCR-1. `POST scrutinies/:id/recompute` (chi presiede; `scrutiny_closed` dopo la chiusura)
ricalcola medie e proposte con `recomputeProposal` del dominio; la scuola sceglie se le proposte
scritte dal docente restano o sono sostituite (`schools.scrutiny_recompute_keeps_edited`, blocco
«Scrutini» nei parametri, che ora mostra anche soglia di arrotondamento e massimo di materie per la
sospensione); `scrutiny_grades.recomputed_at` e pulsante «Ricalcola le proposte» sul tabellone.
Correzioni dell'integrazione: il ricalcolo blocca le righe delle proposte (`FOR UPDATE`), così una
proposta scritta dal docente nello stesso momento non viene sovrascritta né resta attribuita a lui
(test e2e con le due chiamate insieme); il coordinatore del secondo blocco della spec ha una
cattedra nella classe; `core-model.test.ts` ora si aspetta il trigger, non il grant, sulla media di
uno scrutinio chiuso. Migrazioni 0184-0185. `pnpm check` verde: dominio 545, db 153, api 631, web 12.
Aperto: studenti e cattedre aggiunti dopo l'apertura non entrano nel ricalcolo; e2e web del blocco
«Scrutini» non rilanciato (API di sviluppo spenta).

## 2026-11-08: colloqui online e promemoria (MEE-3)

Entrato: MEE-3. `meeting_slots.online_url` (solo https, visto da docente e da chi ha prenotato),
`notification_outbox.scheduled_for` con il worker che aspetta il momento, promemoria per chi prenota
secondo la scuola (`meeting_reminder_days` e `meeting_reminder_time` di `schools`, default il giorno
prima alle 18:00, `GET/POST school/meeting-reminder-settings`, blocco in Parametri), tolto
(`skipped`) se si annulla la prenotazione o l'orario. Correzioni dell'integrazione: il test del
worker guarda solo il promemoria della famiglia (la notifica al docente parte subito); la pagina
della famiglia non promette più il promemoria. Migrazioni 0182-0183 (la funzione dei pendenti non
cambia). Aperto: promemoria anche al docente; collegamento nei colloqui generali; domini ammessi.

## 2026-11-08: colloqui generali (MEE-2)

Entrato: MEE-2. `meeting_days` (RLS, solo in aggiunta: niente UPDATE né DELETE) e
`meeting_slots.meeting_day_id`; `book()` rifiuta con `one_per_teacher` oltre `blocks_per_teacher`
colloqui per figlio e docente nel pomeriggio (lock consultivo; i ricevimenti ordinari non cambiano);
scelta della scuola `meeting_day_blocks_per_teacher` (1) in `/school/meeting-settings`; `GET
/meeting-days`; schermata `/segreteria/colloqui`, etichetta «colloqui generali» nella pagina della
famiglia. Correzione dell'integrazione: un numero diverso da quello della scuola lo dà solo la
presidenza (la segreteria riceve 403 `role_required`; nella web il campo è disabilitato). Migrazioni
0180-0181. `pnpm check` verde con il database (dominio 535, db 148, api 620, web 12); e2e web
«colloqui generali» verde in dev. Aperto: annullare un pomeriggio intero in blocco.

## 2026-11-08: allegati alla domanda del personale (PERS-2)

Entrato: PERS-2. Allegati `staff_request` (ultimo valore di `ATTACHMENT_OWNER_KINDS`): allega e
ritira il richiedente finché la domanda attende (`already_decided`, `request_withdrawn` dopo);
leggono lui e chi la decide, con la stessa regola della decisione (`decisionGroundOf()` in
`apps/api/src/staff-requests/decider.ts`: ruolo fissato da CONF-1 e delega datata in vigore di
PERS-5), non la segreteria. Pulsante «Allegati» in `/personale` e, in sola lettura, in
`/segreteria/personale`. Correzioni dell'integrazione: la regola di chi decide segue PERS-5 (non la
vecchia `mayDecide`), codice `request_withdrawn` come nel resto dello sportello. Specifica
`pers-2.e2e.test.ts` senza skip (4 casi). Migrazione 0179 (`ADD VALUE 'staff_request'`). `pnpm
check` verde con il database (api 613). Aperto: allegare dopo la decisione, ufficio del personale
che legge (parametri da valutare), e2e web del dialogo «Allegati».

## 2026-11-08: notifiche dello sportello del personale (PERS-1)

Entrato: PERS-1. Notifica `staff_request` (ultimo valore di `NOTIFICATION_KINDS`) a chi decide alla
presentazione, anche per malattia e sciopero, e al richiedente alla decisione; porta solo l'id,
mai il tipo né l'esito, email neutra. Chi la riceve: `staffRequestNotifiedRoles()` del dominio e
chi ha quei ruoli oggi; la scuola sceglie se avvisare anche il dirigente delle domande delegate al
vicario (`principalToldOfDelegated`, casella nel blocco «Chi decide ferie e permessi» di
Parametri). Correzioni dell'integrazione: i ruoli in vigore si contano sul giorno italiano (non
`current_date` del server) e con PERS-5 riceve la notifica anche chi ha una delega datata in
vigore (test e2e in più). Migrazioni 0177-0178. `pnpm check` verde con il database (dominio 534, db
145, api 609, web 12); Playwright in dev 54 su 54. Aperto: avviso al DSGA delle decisioni sui
docenti e al ritiro (vedi `docs/decisions.md`).

## 2026-11-08: deleghe datate del dirigente (PERS-5)

Entrato: PERS-5. Deleghe datate del dirigente (`principal_delegations`, `pdl_`;
`POST`/`GET principal-delegations`, revoca con motivo `POST principal-delegations/:id/cancel`),
integrate con la scelta `deputy` di CONF-1; fondamento della decisione (`own`/`standing`/`delegation`)
su `staff_requests`, nelle risposte (`decidedBy`, `decisionGround`, `decisionDelegationId`), nel
registro delle azioni («per delega») e nel protocollo in uscita; parametri `delegation-settings`
(ruoli ammessi, protocollo obbligatorio); blocchi web in Parametri e in Ferie e permessi.
Correzioni dell'integrazione: `inForce` dell'elenco tiene conto anche del ruolo in vigore del
delegato e delle scelte della scuola (come la decisione), `decisionGround` della risposta è una
stringa (i client tollerano valori nuovi), e il caso della domanda propria del vicario delegato
aspetta `own_request`. Migrazioni 0175-0176. `pnpm check` verde con il database (dominio 532, db
144, api 605, web 12); Playwright in dev 54 su 54. Aperto: chi può ricevere una delega (la legge
dice «docenti individuati»), `deputy` senza atto datato, gruppo del richiedente ricavato alla
decisione, altri poteri delegabili (vedi `docs/decisions.md`).

## 2026-11-08: correzione tracciata dell'argomento della lezione (REG-3)

Entrato: REG-3. `POST /lessons/:id/topic` (solo chi ha una firma valida sull'ora, entro
`schools.topic_correction_days`, 0–30, 0 = il giorno stesso; `not_your_lesson`,
`topic_correction_closed`, `topic_unchanged`), versioni precedenti in `lesson_topic_revisions`
(solo in aggiunta), `topicHistory` e `topicCorrectableUntil` in `GET classes/:id/lessons`;
`GET`/`POST /school/register-settings` e blocco «Correzione degli argomenti» in
`/segreteria/parametri`; «Correggi» e «Corretto (n versioni precedenti)» nel registro di classe.
Correzione dell'integrazione: la correzione blocca la riga della lezione (`FOR UPDATE`) prima dei
controlli, così due correzioni insieme o un annullamento a metà danno codici stabili e non l'errore
del trigger. Migrazioni 0173-0174 (tabella, grant, trigger `registro_guard_topic_revision`).
`pnpm check` verde con il database (dominio 527, db 142, api 597, web 12); Playwright in dev
53 su 53. Aperto: famiglie e studenti vedono solo l'argomento in vigore, non le versioni
precedenti; da confermare il massimo di 30 giorni.

## 2026-11-08: strumenti esterni con OAuth 2 e proposte di voto confermate dal docente (PRV-2)

Entrato: PRV-2 (primo passo). Strumenti esterni con OAuth 2 + PKCE (`api_clients`,
`client_grants`, `POST /oauth/token`, rotte Bearer `/client/…`: verifiche del docente, studenti,
voti proposti), proposte di voto confermate dal docente (`grade_proposals`, `/strumenti`), consenso
`/collega`, parametri `client-access-settings` (durata 480 min, punti conservati) in «Parametri
della scuola»; ogni chiamata in `audit_log` con il client; e2e «mai i punti a studenti e famiglie».
Correzioni dell'integrazione: un secondo invio dello strumento per uno studente con un voto
confermato ancora valido è rifiutato (`student_already_graded`), le proposte di una verifica
annullata spariscono da `/strumenti` e non si confermano (`assessment_cancelled`, si scartano),
«Conferma tutti» conferma solo le proposte mostrate (`proposalIds`), il docente sceglie il peso dei
voti confermati (0–10, 1 all'inizio, come a mano); il parser dei form del token endpoint passa da
`useBodyParser` di Nest (prima l'API non partiva). Migrazioni 0171-0172. `pnpm check` verde con il
database (dominio 520, db 138, api 592, web 12); Playwright «strumenti: …» verde in dev, la suite
intera 50 su 52 con la macchina carica (il registro sul telefono, verde rilanciato da solo).
Aperto: «Collega al registro» e «Manda al registro» in `tools/verifiche` (secondo passo, nel suo
repository); la scheda «Voti» della classe non richiama le proposte in attesa.

## 2026-11-08: la prova del compositore allegata alla verifica (PRV-1)

Entrato: PRV-1. La prova del compositore allegata alla verifica in agenda (`ownerKind=assessment`,
anche `.json`, più file), riservata a docente e presidenza fino a `POST
/assessments/:id/release-papers`; da quando e chi la legge prima lo sceglie la scuola
(`/school/assessment-paper-settings`, blocco in Parametri); finestra «Prova» nell'agenda della
classe, «Prove delle verifiche» nell'agenda della famiglia. Correzioni dell'integrazione: il rilascio
non si riscrive né si toglie neanche nel database (trigger `registro_guard_papers_release`, con test
in `packages/db/src/assessment-papers.test.ts`); l'agenda della famiglia elenca le prove mostrate
fino a un anno indietro invece di una finestra fissa di 60 giorni. Migrazioni 0169-0170. `pnpm
check` verde con il database (dominio 508, db 134, api 573, web 12); e2e web in dev: 49 su 51 sull'intera suite con la macchina carica (il
registro sul telefono e «calendario e parametri» per tempo scaduto), verdi rilanciati da soli insieme ai
due test di PRV-1. Aperto: nessuna notifica alle
famiglie al rilascio, la segreteria non vede la prova, nessun modo di darla a un solo collega.

## 2026-11-08: ritocchi a mano, ore bloccate e «Rigenera» nella bozza dell'orario (ORA-4)

Entrato: ORA-4. Nella bozza dell'orario «Sposta»/«Scambia» due ore della stessa classe (rifiutato
con le regole rigide come nel resoconto: `swap_breaks_rules`), ore bloccate (`POST drafts/:id/locks`)
e «Rigenera» (`POST drafts/:id/regenerate`) che le tiene ferme con le collocazioni fisse del motore
(`fixed`); bozza «in corso» da oltre 10 minuti di nuovo in coda
(`registro_schools_with_stale_timetable_drafts`). Dominio +8 test, e2e API nuovo
(`ora-4.e2e.test.ts`), caso RLS. Correzioni dell'integrazione: la scelta di «Sposta» si azzera
cambiando classe o vista e «Scambia» compare solo sulle ore della stessa classe (prima si potevano
scambiare due ore della classe di prima); e2e web in `admin.e2e.ts` (scambio, blocco, axe), con un
giro del worker a comando (`pnpm --filter @registro/api drafts:once <scuola>`). Migrazioni
0167-0168. `pnpm check` verde con il database (dominio 498, db 131, api 566, web 12); e2e web in
dev 49 su 50 al primo giro (`phone.e2e.ts`, scorrimento laterale del registro, verde rilanciato da
solo con la macchina carica). Aperto: dopo uno scambio le aule di tutta la bozza si riabbinano.

## 2026-11-08: cambiare classe senza uscire dalla sezione, e2e del selettore e dell'organigramma (UI-2)

Entrato: UI-2. Seconda classe (5ª A, senza studenti) del docente nella scuola di prova degli e2e;
e2e del selettore delle classi (`class-switcher.e2e.ts`: dall'agenda della 4ª B a quella della 5ª A
da tastiera, la Giornata che mantiene `?ora=3`, ⌘K «5A agenda», axe su ogni passo) e
dell'organigramma (`organigram.e2e.ts`: incarico registrato e annullato dalla presidenza, lettura
del docente senza il pulsante); la palette trova le classi col nome corto («4B»). Correzione
dell'integrazione: l'e2e aspetta che il selettore finisca di aprirsi prima di axe (il contrasto
letto a metà dissolvenza falliva). Migrazioni: nessuna. `pnpm check` verde con il database; e2e
web in dev verdi (48). Aperto: l'organigramma ora mostra due classi senza coordinatore (nessun
test lo conta).

## 2026-11-08: anticipi, entrate posticipate e uscite anticipate (SUB-6)

Entrato: SUB-6. Anticipi (`POST cover/anticipate`, supplenza `kind: anticipation` con `movedSlot` e
uscita della classe), entrate posticipate e uscite anticipate (`POST cover/resolve`, `class_events`
`late_entry`/`early_exit`) nel cruscotto, in un gruppo a parte che non conta per «contesa»; avviso
a famiglie e studenti con presa visione; foglio firme con «anticipo», «entrata posticipata»,
«uscita anticipata» e l'elenco delle classi per la portineria; scelte della scuola in `GET/POST
school/cover-options-settings`. Correzioni della revisione: niente anticipo in un'ora in cui la
classe è fuori (`class_away`), chi ha anticipato non si assegna nell'ora lasciata, si annulla solo
l'entrata o l'uscita più esterna (`class_change_not_outermost`) con nuovo avviso dell'ora che vale,
la web prende l'ora d'uscita dall'API. Migrazioni 0165-0166. Test: dominio +9, foglio firme +1, e2e
`sub-6.e2e.test.ts` (7) con il database; `pnpm check` verde con il database. Aperto: permessi
d'uscita già firmati (da sentire un DS), presenze degli studenti, avviso di annullamento, lezione
propria di chi anticipa, avviso da `POST class-events`; nessun e2e web.

## 2026-11-08: i tipi di verifica che contano e le verifiche di gruppo (REG-6)

Entrato: REG-6. I tipi di verifica che contano nei limiti li sceglie la scuola
(`schools.counted_assessment_kinds`, `GET`/`POST /school/assessment-settings`, blocco «Verifiche
che contano nei limiti» in `/segreteria/parametri`); verifiche di gruppo (`assessments.study_group_id`,
«Per chi» nell'agenda della classe per chi insegna a un gruppo); `checkAssessmentLoad` conta per
studente. Migrazioni 0163-0164. Test: 6 di dominio, 2 db, e2e `reg-6` senza skip (con il rifiuto
`study_group_not_in_class` e `studyGroupId` nell'agenda), `assessment-settings` in `criteria.e2e`;
`pnpm check` con il database verde (api 554 test). Aperto: l'agenda di famiglie e studenti mostra
anche le verifiche degli altri gruppi; `AgendaWeek` non segna le verifiche di gruppo; nessun e2e
web per il blocco nuovo.

## 2026-11-08: il modello del verbale dello scrutinio lo sceglie la scuola (CONF-10)

Entrato: CONF-10. Modello del verbale di scrutinio e parole degli esiti della scuola
(`schools.scrutiny_minutes_template`/`_labels`, `GET/POST school/scrutiny-minutes-settings`,
`scrutinyMinutesDraft(facts, template, labels)` nel dominio; vuoto = il testo di prima), blocco
«Verbale dello scrutinio» in `/segreteria/parametri`; `CriteriaGroup.check?` per le regole oltre
lo schema; migrazioni 0161-0162. `pnpm check` con il database verde (api 550 test), e2e web nuovo verde (la
suite intera 42 su 43: «il docente di religione firma» fallisce solo nella corsa completa, da
solo passa). Aperto: `{date}` resta in formato ISO; un modello solo per tutti i tipi di scrutinio.

## 2026-11-08: il preavviso di convocazione si sceglie per tipo di organo (CONF-9)

Entrato: CONF-9. Preavviso di convocazione per tipo di organo (`schools.convocation_notice_by_kind`,
`GET/POST school/convocation-settings`, `noticeDaysFor` nel dominio; un tipo assente usa il
preavviso della scuola), blocco «Preavviso delle convocazioni» in `/segreteria/parametri`;
migrazioni 0159-0160. `pnpm check` con il database verde (api 546 test), e2e web di
`admin.e2e.ts` e di tutta la suite verdi (42). Aperto: il modulo di convocazione in `organi` dice
ancora «meno preavviso di quello della scuola» invece dei giorni del tipo di organo.

## 2026-11-08: quali registri delle delibere legge tutto il personale lo sceglie la scuola (CONF-8)

Entrato: CONF-8. Registri delle delibere letti da tutto il personale scelti dalla scuola
(`schools.public_register_body_kinds`, `publicRegisterFor` di `/school/deliberation-settings`,
`isPublicRegister` nel dominio; predefinito collegio, consiglio d'istituto e giunta), blocco
«Organi collegiali» in `/segreteria/parametri` (registri pubblici, collegio perfetto, parità);
il GLO non si apre mai (contratto, dominio e vincolo del database); migrazioni 0157-0158.
`pnpm check` con il database: e2e di CONF-8 e dei criteri verdi. Aperto: e2e web di
`admin.e2e.ts` da lanciare con API e web accesi.

## 2026-11-08: i giorni di pubblicazione all'albo per tipo di atto li sceglie la scuola (CONF-7)

Entrato: CONF-7. Giorni di pubblicazione all'albo per tipo di atto scelti dalla scuola
(`schools.albo_publication_days`, `GET`/`POST school/albo-settings`, `publicationDays` e
`publicationDaysByKind` nel dominio, blocco nella pagina dell'albo della segreteria; 15 resta il
valore iniziale, migrazioni 0155-0156). `pnpm check` con il database: api 540 (e2e dell'albo e
dei nuovi parametri verdi), e2e web della scheda verde. Aperto: i giorni reali per bandi e
graduatorie da verificare sulle norme (ora li imposta la scuola); il blocco usa input numerici
nativi (`fields.tsx` non ha un campo numerico); l'e2e web «il docente di religione firma la
lezione solo per il suo gruppo» fallisce anche da solo, estraneo all'albo.

## 2026-11-08: gli accompagnatori in più per gli studenti con disabilità li sceglie la scuola (CONF-6)

Entrato: CONF-6. Accompagnatori in più per gli studenti con disabilità nelle uscite scelti dalla
scuola (`schools.trip_disability_companion_ratio`, default 1, vuoto = nessuno automatico,
migrazioni 0153-0154) in `organisation-settings`, blocco «Uscite didattiche» in
`/segreteria/parametri`. `pnpm check` con il database: api 537 (e2e di CONF-6 e dei criteri
verdi). Aperto: la deroga per singola uscita; `requiredCompanions` non conta gli accompagnatori
in più (il rifiuto arriva all'approvazione); e2e web dei parametri da lanciare (API di sviluppo
spenta all'integrazione).

## 2026-11-08: le categorie di nota le sceglie la scuola (CONF-5)

Entrato: CONF-5. Categorie di nota della scuola (`note_categories` con RLS, `notes.category_id`,
migrazioni 0151-0152, `GET/POST note-categories`, suggerite solo a richiesta); `kind` ricavato
dalla categoria; rischio di abbandono e provvedimenti contano le note «disciplinari» per la scelta
della scuola; blocco «Categorie di nota» in `/segreteria/parametri`, scelta della categoria nella
nuova nota (se le categorie non si leggono, errore con «Riprova» e niente invio). `pnpm check` con
il database: dominio 462, db 127, api 536, web 11; e2e web verdi in dev (telefono rosso nel giro
completo, verde da solo). Aperto: nessun e2e web con categorie (la scuola di prova non ne ha); la
nota è rossa quando conta come disciplinare, non più per il tipo.

## 2026-11-08: chi pubblica le comunicazioni lo sceglie la scuola (CONF-4)

Entrato: CONF-4. Chi pubblica le comunicazioni per ambito è una scelta della scuola (`PublishPolicy`
in `mayPublish`, colonne `publish_*_rule` su `schools`, migrazioni 0149-0150, `GET`/`POST
school/communication-settings`, blocco «Chi pubblica le comunicazioni» in Parametri). Il referente
di plesso può scrivere al suo plesso, la classe si può riservare al coordinatore; predefinito come
prima. «Nuova comunicazione» mostra al personale gli ambiti che la scuola non riserva
all'amministrazione (l'API decide chi è il referente o il coordinatore). `pnpm check` con il
database: dominio 457, db 125, api 531, web 10; e2e web «calendario e parametri» verde in dev.
Aperto: le circolari protocollate non passano da `mayPublish`; la schermata non sa ancora se la
persona è proprio il referente o il coordinatore (servirebbe «che cosa posso pubblicare»); e2e «il
docente di religione…» rosso nel giro completo, verde da solo.

## 2026-11-08: la scuola sceglie come avvisa chi non ha scelto (CONF-3)

Entrato: CONF-3. Tabella `school_notification_defaults` (RLS, chiave scuola-tipo-canale, niente
`DELETE`; migrazioni 0147-0148), `effectiveMode`/`preferenceMatrix` con la scelta della scuola come
parametro (persona, poi scuola, poi suggerimento del registro), `GET`/`POST
school/notification-defaults` (scrive la presidenza, in `audit_log`), blocco «Notifiche alle
persone» in `/segreteria/parametri` con ritorno ai suggerimenti. `pnpm check` con il database:
dominio 452, db 125, api 522, web 9; e2e web «calendario e parametri» verde in dev. Aperto: le
righe non si cancellano (il ritorno ai suggerimenti salva il modo suggerito); l'invito resta fisso
(email subito); e2e «il docente di religione…» rosso nel giro completo, verde da solo.

## 2026-11-08: la soglia «vicino al limite di assenze» la sceglie la scuola (CONF-2)

Entrato: CONF-2. Colonna `schools.attendance_warning_share` (0,80, fra 0 escluso e 1) nel gruppo
`RISK` (`attendanceWarningShare` in `GET`/`POST school/risk-settings`, facoltativo nel `POST`), letta da
`yearValidity`: cruscotto del docente, famiglia, statistiche e scrutinio; migrazioni 0145-0146.
Blocco «Assenze e rischio di abbandono» in `/segreteria/parametri`, con anche le soglie di rischio
(prima senza schermata). `pnpm check` con il database: dominio 450, db 124, api 519, web 9; e2e web
dei parametri verdi in dev. Aperto: `RiskSettingsSchema` unico per ingresso e uscita (il campo è
facoltativo anche nella risposta); e2e web «il docente di religione firma la lezione solo per il
suo gruppo» ancora rosso in dev (domenica), non toccato.

## 2026-11-08: chi decide ferie e permessi lo sceglie la scuola (CONF-1)

Entrato: CONF-1. Colonne `schools.staff_ata_decider` (`dsga`|`principal`), `staff_teacher_decider`
(`principal`|`deputy`) e `staff_dsga_roles`, `decider_role` anche `vice_principal` (0143-0144);
`staffRequestDecider(roles, policy)`, gruppo `STAFF_DECIDERS` con `GET`/`POST
school/staff-decider-settings` che **scrive solo il dirigente** (correzione della revisione: il
vicario non può darsi la delega da solo; nuovo `writers` nei gruppi di `criteria.ts`); il vicario
decide le domande delegate per ruolo effettivo; blocco «Chi decide ferie e permessi» in Parametri.
`pnpm check` con il database: dominio 445, db 121, api 514, web 9; e2e web del blocco verde in dev.
Aperto: «sentito il DSGA» non registrato; PERS-5 (delega datata) da conciliare con `deputy`; il
vicario vede la voce di menu anche senza delega (coda vuota); e2e web «il docente di religione firma
la lezione solo per il suo gruppo» rosso in dev oggi (domenica), non toccato da CONF-1.

## 2026-11-08: il cruscotto delle supplenze lo configura la scuola; revisione delle scelte fisse

Entrato: tipi di ora a disposizione della scuola (`availability_types`, 0141-0142: nome, ordine,
fuori uso; quattro suggeriti solo su richiesta) e criteri del cruscotto in ordine
(`schools.cover_criteria`, `GET/POST school/cover-settings`); `rankCandidates` riceve i criteri,
niente più ordine fisso; riquadri «Criteri delle supplenze» e «Tipi di ora a disposizione» in
`/segreteria/supplenze`. Regola in `AGENTS.md` §7: niente scelte della scuola fisse nel codice.
Revisione di tutta la repo (6 cercatori + verifica): 11 scelte fisse, schede `CONF-1`…`CONF-10` più
REG-6. E2e della webapp rilanciati **in dev** contro i server accesi (la build non serve): 36/37,
l'unico rosso dipendeva dalla domenica ed è corretto; nuovo e2e dei criteri verde. Test dell'API del
«da firmare oggi» saltato la domenica. `pnpm check` verde: dominio 441, db 119, api 508, web 9.
Aperto: CONF-1…10, SUB-6, il resto di ORA-4, PRV-1, PRV-2.

## 2026-11-07: supplenze per plesso e ore a disposizione con il tipo (SUB-4)

Entrato: SUB-4, parti su plesso e tipo. `staff_availability.kind` e `note` (0140), ordine fra i
disponibili (ora «D», disposizione, potenziamento, progetto), motivi `enhancement`, `project`,
`support_disposal`, `check_campus`; `GET cover/dashboard?campusId=`, `GET staff-availability`; nella
web la scelta del plesso e il riquadro «Ore a disposizione» (prima non c'era una schermata per
registrarle), provato a mano. Test nuovi: dominio e `apps/api/src/cover/sub-4.e2e.test.ts`.
Anticipi, entrate posticipate e uscite anticipate nella scheda nuova SUB-6. Aggiornato anche il
sottomodulo `tools/verifiche` (ab83a76) e scritte PRV-1 e PRV-2 per collegare il compositore.

## 2026-11-07: avviso al supplente con presa visione (SUB-1)

Entrato: SUB-1. Notifica `substitution` (subito anche per email di default, `KIND_DEFAULT_MODES`),
colonna `substitutions.seen_at` (0139), `POST substitutions/:id/seen`, «Le tue supplenze» in cima a
«Oggi» (`apps/web/src/components/my-substitutions.tsx`), «Vista / Non ancora vista» nel cruscotto
delle supplenze. Test: dominio (matrice delle preferenze 20 voci), e2e del cruscotto.

## 2026-11-07: dati del generatore dell'orario (ORA-2)

Entrato: ORA-2. Tabelle `timetable_settings`, `teaching_loads`, `teacher_timetable_terms` (0134 e
0135), regole in `packages/domain/src/timetable-planning.ts` (settimana, carico della cattedra, ore
assenti e desiderata), modulo `apps/api/src/timetable-planning/` sotto `/timetable-generator`.
Corretto anche `meeting-day.e2e.test.ts`, che usava una data ormai passata.

Poi ORA-3: tabella `timetable_drafts` (0136 e 0137, con la funzione che dice al worker quali scuole
hanno bozze in coda), `prepareSolverInput` e il resoconto in italiano in
`packages/domain/src/timetable-drafts.ts`, `apps/api/src/worker/timetable-drafts.ts`, rotte
`/timetable-generator/drafts`; `GET /timetable-generator` dice cosa manca per generare.

Poi ORA-4, prima parte: pubblicazione (`POST …/drafts/:id/publish`, 0138 con `published_from`) e la
schermata `/segreteria/orario/generatore` (settimana, cattedre, docenti con ore assenti e
desiderata, bozze con i costi, griglia per classe, docente e aula, «Pubblica»), provata a mano in
sviluppo con il worker acceso: bozza valida, 0 ore buche. Nuovo e2e in `admin.e2e.ts`, **non
lanciato** (serve una build). In Playwright il clic forzato su una `Checkbox` controllata non
cambia lo stato: si usa la tastiera (spazio). Resta in ORA-4: ritocchi a mano, ore bloccate, bozze
ferme «in corso».

## 2026-11-04: rendiconto e liquidazione delle nomine (COMP-3)

Entrato: COMP-3. Tabella `appointment_reports` (0129 e 0130 con il trigger della verifica e del
pagamento una volta sola), `apps/api/src/compensation/reports.service.ts`, regole in
`packages/domain/src/compensation-reports.ts`; nello sportello «Rendiconta», in `/segreteria/nomine`
la verifica del DS e il blocco «Liquidazione» del DSGA con il prospetto CSV. Provato in dev dal
rendiconto al pagamento. Nuova scheda COMP-4 (ore precompilate dal registro).
Poi PERS-8, fascicolo del personale: colonne nuove di `staff_contracts`, tabella `staff_degrees`,
`protocol_files.staff_user_id` (0131 e 0132), modulo `apps/api/src/staff-records/`, pagine
`/segreteria/personale/[id]` (dal nome in «Personale e famiglie») e `/personale/fascicolo`.
Aggiornata SUB-4 con le regole nuove dell'anticipo di `teachers-table` (0cf25d4).
Poi le voci «Da verificare» chiuse sulle fonti (tariffe del CCNL 2019-21 con il 10% in più dal
2024, coefficiente 1,327, aree ATA; migrazione 0133) e ORA-1, il motore del generatore dell'orario
(`packages/domain/src/timetable-solver.ts`): 20 classi e 56 docenti inventati, orario valido in 2-9 s.
Resta: ORA-2…6, COMP-4, PERS-9…14; e2e della webapp da rilanciare e da scrivere per MOF, nomine, liquidazione e fascicolo.

## 2026-11-03: budget del MOF (COMP-1)

Entrato: COMP-1, budget del fondo d'istituto: tabelle `compensation_funds`, `compensation_variations`,
`compensation_lines` (migrazioni 0125 e 0126 con RLS), modulo `apps/api/src/compensation/`, regole in
`packages/domain/src/compensation.ts`, pagina `/segreteria/mof` per DS e DSGA, capacità
`compensation.manage`. Sottomodulo `tools/verifiche` aggiornato («Escludi dalla prova»).
`pnpm check` verde: 1006 test (dominio 406, db 111, api 480, web 9), 51 saltati come specifiche.
Provato in dev: 42.000 € di FIS, 300 ore × 17,50 €, un forfait oltre il disponibile rifiutato.
Poi COMP-2, nomine: tabella `staff_appointments` (0127 e 0128, con il trigger della risposta unica),
`apps/api/src/compensation/appointments.*`, pagina `/segreteria/nomine` per il DS, «Le mie nomine»
nello sportello del personale; notifica `appointment`, capacità `appointments.issue`. Provato in
dev: nomina protocollata 1/2026, accettata dal docente.
Resta: COMP-3 (rendiconto e liquidazione); e2e della webapp da rilanciare e da scrivere per MOF e nomine.

## 2026-10-26/27: chiuse le schede facili, stile istituzionale, supplenze, segreteria digitale

Entrato: SCR-W18, W21, W22, PWA-2, AUTH-3; importazioni da Excel e Google Sheets; contrasto AA della
palette; controlli dei form nostri su React Aria in tutte le schermate (UI-1); Titillium, blu del
Ministero e icone Phosphor; registro della giornata rifatto (striscia della settimana, stato delle
ore, argomento in linea); supplenze dell'ultimo minuto con ore liberate e motivi (migrazione 0122);
organigramma (ORG-1, migrazioni 0123-0124). Decisione dell'umano: la segreteria digitale è la fase
9 e la prossima priorità (`docs/plans/2026-10-27-segreteria-digitale.md`), con le schede PERS-8…14,
ORG-2, COMP-1…3, INT-1, TXT-1…4, ADM-1, UI-2. Numeri: `pnpm check` verde, 980 test (51 saltati
come specifiche); e2e 36/36 prima dell'organigramma. Aperto: e2e da rilanciare dopo ORG-1 (disco
quasi pieno), la pagina dell'organigramma non ha ancora un e2e; UI-2 (cambio di classe
dall'intestazione) fatto nel codice, senza e2e.

- 2026-10-28 — fix(web): agenda della classe: la settimana non è più tagliata a destra (colonne da 96 px), la colonna di oggi in risalto, l'avviso del limite delle verifiche verde con la spunta (rosso con l'icona di avviso se si sfora); cambio di classe provato a mano in sviluppo.
- 2026-10-30 — chore: sottomodulo `tools/verifiche` (strumento delle verifiche, test-composer-tool su GitHub), `tools/` fuori da lint e controlli; `teachers-table` seguito a ogni sessione (ultimo esaminato `a19dd96`: sostegno nella sua classe, ora «D», anticipi, finiti in SUB-4); storia di git controllata per il push (pulita).
- 2026-10-28 — feat(cover): «già a scuola» conta anche chi ha lezione l'ora dopo; confronto con `teachers-table` (lo strumento della referente delle supplenze del Buontalenti, fuori dal repository) e schede SUB-1…4 (avviso al supplente con presa visione, foglio da copiare e stampare, ore coperte e contese nel cruscotto, plesso e tipo di disponibilità).
- 2026-10-29 — feat(cover): SUB-3 cruscotto delle supplenze: l'ora data resta con «✓ Supplenza a …» e «Togli» (annullamento con motivo, che annulla anche il recupero nella banca ore), segnale «contesa» quando in un'ora le ore da coprire sono più dei docenti liberi distinti, le ore senza nessuno in cima; si assegna con un clic sul nome e una conferma. Contratto: `covered`, `contested`. E2e della webapp aggiornato (`admin.e2e.ts`), non rilanciato (niente build).
- 2026-10-29 — feat(web): SUB-2 «Foglio firme» in `/segreteria/supplenze`: stampa solo il foglio (una pagina per plesso, data e plesso in alto) con Assente, Classe, Ora, In sostituzione, Firma, per assente e ora; le ore ancora da dare restano con il nome vuoto; «Copia» mette lo stesso contenuto negli appunti in testo. Mai il motivo dell'assenza. Comprende anche le supplenze date senza assenza registrata. Test di unità della web: 7.
- 2026-10-29 — feat(cover): SUB-5 il sostegno nelle supplenze: il docente di sostegno in compresenza non copre l'ora del collega (resta candidato «sostegno in classe», ultimo tra chi non costa), è liberato quando gli studenti con PEI della sua classe sono tutti assenti («studente seguito assente», mai il nome), e se è assente lui vanno prima i colleghi di sostegno. `POST /cover/assign` accetta ora i liberati (prima `substitute_busy`). Contratto: `supportPost`, `supportTeacher`, `supportInClass`, `followedStudentAbsent`. Punti «Da verificare» in `docs/decisions.md`.

- 2026-10-26 — fix(web): contrasto della palette Designers Italia: `--muted`, `--faint`, `--red` e `--green` un poco più scuri (4,7–4,9:1 sui fondi tenui di `.tag`, `.count` e righe evidenziate, prima 4,3–4,5). Gli e2e erano 21 rossi su 35 per axe `color-contrast`; ora verdi. `pnpm check` verde con il database attivo: 964 test.
- 2026-10-26 — feat(web): SCR-W22 `/segreteria/moduli`: moduli e consensi della scuola con tipo, versione, scadenza (o «Ritirato») e risposte, e per ciascuno le classi e gli studenti con la risposta, da chi e quando. Voce «Moduli e consensi» nella segreteria. E2e: axe sulla pagina e, nell'uscita, la segreteria vede l'autorizzazione della famiglia.
- 2026-10-26 — feat(web): SCR-W18 `/famiglia/[sid]/pagelle`: le pagelle degli scrutini chiusi (`GET /students/:id/report-cards`), da leggere in `ReportCardDialog` o da scaricare in PDF; tolto «presto» dalla voce. E2e: stato vuoto con axe; nessun e2e chiude uno scrutinio, quindi l'elenco pieno non è provato nel browser.
- 2026-10-26 — feat(web): SCR-W21 `/scegli-password`: dal link dell’invito si sceglie la password (due volte, almeno 12 caratteri) con `POST /api/auth/reset-password`, poi «Accedi»; un token scaduto o usato (400, o `?error=` di Better Auth) dice di chiedere un nuovo invito; dopo la risposta il token esce dalla barra degli indirizzi. E2e: token inventato, con axe; il caso riuscito è provato nell’API (`invitation.e2e.test.ts`), non nel browser.
- 2026-10-26 — feat(web): PWA-2 icone maskable 192 e 512 (`apps/web/public/icon-maskable-512.png`) a tutto quadrato (il foglio sta entro il cerchio sicuro dell'80%), le altre restano `any`; colore dell'icona e `theme_color` da `#1f4e79` a `#17324d` (ardesia della palette Designers Italia, come il marchio nell'app). Si rigenerano con `node apps/web/scripts/make-icons.mjs` (sharp di Next.js).
- 2026-10-26 — feat(web): AUTH-3 pulsanti «Entra con SPID» ed «Entra con CIE» in `/accedi` blu `#06c` con i loghi ufficiali (`apps/web/public/spid.svg`, `apps/web/public/cie.svg`), focus visibile, logo decorativo e testo nel pulsante. Provati a occhio con l'API simulata (l'API di prova non ha SPID). Da verificare: licenza del logo CIE (`docs/decisions.md`).
- 2026-10-26 — feat(web): importazioni anche da Excel (`.xlsx`, anche scaricato da Google Sheets) convertito in CSV nel browser, e dalle celle copiate da un foglio (`parseCsv()` riconosce le tabulazioni). Le date diventano ISO. E2e: `apps/web/e2e/files/docenti.xlsx` (dati inventati) e un incolla con tabulazioni. Nuova dipendenza della web: `read-excel-file` 9.3.12 (MIT).
- 2026-10-26 — feat(web): controlli dei form nuovi, sullo stile di Linear (`SelectField`, `DateField`, `TimeField`, `Checkbox` in `apps/web/src/components/fields.tsx`, su React Aria Components), campi nativi con lo stesso aspetto; portata la prima schermata (`/uscite`). E2e dell'uscita e axe verdi. Il resto delle schermate: UI-1 (facile).
- 2026-10-26 — feat(web): stile istituzionale: Titillium Web, blu `#003366` del Ministero, icone Phosphor; registro della giornata rifatto con la striscia della settimana, barretta di stato sulle ore, argomento in linea, Ed. civica e Orientamento come etichette, data dei compiti e select nuove, appello a tutta larghezza con i pannelli sotto; titoli a 26 px. E2e 36/36 (axe ha fatto togliere due `aria-label` che non contenevano il testo visibile).
- 2026-10-27 — feat(web): UI-1 chiusa: select, date, ore e checkbox nuove in tutte le schermate (due agenti in parallelo, 44 file); `TimeField` manda `HH:MM` (React Aria mandava i secondi e l'API rifiutava), `SelectField` sceglie la prima opzione come una select nativa anche quando le opzioni arrivano dopo. Rifiniture comuni: percorso, intestazione, sotto-schede della classe sottolineate, titoli dei blocchi, avvisi con bordo, `Stepper` per indietro/avanti, griglia delle ore nella giornata, icone Phosphor anche nei promemoria. Tolta dalle preferenze la notifica d'invito (non si disattiva). E2e 36/36 con `pick`/`fillDate`/`fillTime`; il test della firma usa la 1ª ora (la 2ª è d'inglese il martedì e il giovedì).
- 2026-10-27 — docs: piano della segreteria digitale (`docs/plans/2026-10-27-segreteria-digitale.md`, fase 9 della roadmap, decisione dell'umano): sei moduli in ordine, prime schede del personale PERS-8…PERS-14 e ADM-1 (un DSGA rilegge i flussi); tabella dei concorrenti aggiornata.
- 2026-10-27 — feat(api,web): supplenze dell'ultimo minuto: ore liberate dalle classi fuori (chiuse, in uscita, in stage: nuovo evento `work_placement`, migrazione 0122), priorità a chi insegna nella classe e nella sezione, a chi è già a scuola, in fondo il cambio di plesso; motivi nel cruscotto (`reasons`) e nella pagina delle supplenze. Test: dominio (ordine e motivi), e2e dell'API (docente liberato dallo stage).
- 2026-10-27 — docs: schede dell'organigramma e dei compensi (ORG-1, COMP-1…3), dell'interoperabilità con SIDI, NoiPA e PDND (INT-1, umano) e dei libri di testo (TXT-1…4), su richiesta dell'umano; piano della segreteria digitale aggiornato.
- 2026-10-27 — feat(api,web): ORG-1 organigramma dell'anno: tabella `staff_assignments` (`sas`, migrazioni 0123 e 0124 con RLS, grant e `guard_cancellation`), `POST staff-assignments` e `…/:id/cancel` per la presidenza, `GET organigram` per tutto il personale (dirigenza, incarichi per tipo, coordinatori, dipartimenti e commissioni con il referente); pagina `/organigramma` con «Aggiungi un incarico» e «Annulla». `pnpm check` verde: 980 test (dominio 396, db 109, api 469, web 6), prima 964. Resta: versione pubblica (ORG-2), collegamento alla nomina (COMP-2).

## 2026-10-21: revisione di sicurezza dei moduli del 21/10 e schede difficili

- API-1: errori del livello HTTP (corpo non JSON, troppo grande, tipo ignoto, rotta inesistente)
  con codici stabili; `requestId` UUID anche in `x-request-id`. Test: 744 → 755.
- Sicurezza: l'ufficio alunni poteva darsi il ruolo di segreteria o di referente; ora un ufficio
  assegna solo ruoli di cui ha i poteri e mai a sé stesso (chiude RUO-3). Test: 755 → 757.
- Sicurezza: il partner di pagamento finto non parte in produzione (`NODE_ENV`), pagamenti spenti
  con `PAYMENTS_DRIVER=none` (503); pagamento simulato mai nel futuro.
- Sicurezza: gli allegati di un documento approvato e di un verbale approvato (organi collegiali,
  scrutinio) non si aggiungono né si ritirano (`act_approved`); il verbale espone il suo `id`.
- Sicurezza: il supplente del giorno non legge più tabellone, verbale dello scrutinio (e allegati) e
  statistiche della classe (`requireClassTeacherAccess`).
- Sicurezza: moduli e consensi, una nuova versione la pubblica solo chi poteva ritirare la vecchia;
  lo stato di un modulo mostra al docente solo le sue classi.
- Sicurezza: le deleghe al ritiro date da un tutore escluso dal giudice cadono con l'esclusione;
  dai 18 anni dello studente nessuna delega vale più.
- Sicurezza: il GLO si chiude al tutore escluso dopo la convocazione (riunioni, verbali, allegati,
  delibere) e segue la regola della scuola per i maggiorenni; il registro degli eletti è per il
  personale.
- Correttezza: in un'uscita approvata è fuori classe solo chi ha l'autorizzazione accettata (gli
  altri restano nell'appello e nella lista di evacuazione); un partecipante viene dalle classi
  dell'uscita.
- Sicurezza: le adesioni a uno sciopero (nomi) le leggono solo presidenza, DSGA e ufficio del
  personale, con la lettura registrata; l'ufficio che prepara le circolari segue solo quelle numerate,
  non le comunicazioni di un docente alle famiglie.
- Segreteria: il passaggio al nuovo anno si fa una volta sola (`already_rolled_over`) e non sposta
  chi si è ritirato o trasferito l'ultimo giorno; CSV esportati difesi anche da tab e a capo
  davanti a una formula, numeri negativi intatti.
- Delibere: nessuna delibera in una riunione con il verbale già approvato (`minutes_approved`).
- Privacy: l'archivio pubblico dell'albo non mostra più oggetto e motivo di annullamento.
- Privacy: l'oggetto a protocollo delle domande del personale è uguale per ogni tipo, così malattia
  e sciopero non si distinguono dalle ferie leggendo il protocollo.
- Database (0086, solo aggiunte): testi obbligatori non vuoti e facoltativi mai stringa vuota
  (`CHECK … NOT VALID`, l'aggiornamento non fallisce sui dati vecchi), motivazione obbligatoria per
  il non ammesso, allegati congelati sugli atti approvati (trigger), un solo documento per atto
  dell'albo (indice unico). Il database di sviluppo va aggiornato con `pnpm db:migrate`.
- Correttezza: assenze del personale e accompagnatori solo per personale in servizio; la prova di
  recupero su cui poggia l'esito di settembre non si annulla prima dell'esito; domande del personale
  in serie per persona (limiti) e titolario creato una volta; nessun atto in una riunione annullata,
  nessun annullamento di una riunione con verbale approvato.
- Repository: `apps/api/src/storage/` non era mai stato committato (lo escludeva `storage/` del
  `.gitignore`): ora si ignorano solo le cartelle del driver locale.
- Correttezza: approvazione di un verbale (organi, scrutinio) e di un documento in serie con le
  nuove versioni (`lockAct`): mai una versione approvata sotto una più recente.
- Segreteria: l'importazione di docenti e tutori è davvero «tutto o niente»: prima le persone
  (`PeopleService.prepareMember`), poi ruoli e tutele in una sola transazione.
- Pagamenti: se la scrittura degli avvisi fallisce, le posizioni già aperte si annullano presso il
  partner; l'aggiornamento registra l'annullamento fatto dal partner. PAG-2 sale a `difficile`.
- Organi collegiali: componenti e candidati sono persone della scuola (`not_a_school_member`).
- API-2: log in JSON (`LOG_LEVEL`), una riga per richiesta con il modello di rotta, errori senza
  messaggio, Better Auth nello stesso logger; un test prova che email, nomi e corpi non ci finiscono.
- ALBO-1 e ALBO-2: CORS aperto senza credenziali sulle sole rotte `/public/`, limite per indirizzo
  con 429 e `Retry-After` (`PUBLIC_RATE_LIMIT`, `TRUST_PROXY`).
- WEBAPI-1: `GET /me/communications/sent` e la vista «Inviate» delle comunicazioni per il personale.
- WEBAPI-2: la scheda della segreteria mostra genitori e tutori (`GET /students/:id/guardians` esisteva già), con gli esclusi e la maggiore età.
- WEBAPI-3: `POST /students/:id/account` (solo la segreteria, una volta, mai l'account di un genitore) e il modulo nella scheda della segreteria.
- WEBAPI-4: `GET /students/:id/lessons` (classe e gruppi dello studente, niente firme, al massimo due mesi), argomento accanto alle lezioni di oggi della famiglia.
- WEBAPI-5 e WEBAPI-9: `GET /me/students` con classe, maggiore età e `mayJustify` (la stessa regola di `POST /justifications`); la lista segue la regola della scuola per i genitori dei maggiorenni; la webapp mostra la classe e il pulsante «Giustifica» solo a chi può.
- WEBAPI-8: `GET /me/timetable` e `GET /me/agenda` (una chiamata per tutte le classi del docente); la pagina «Il mio orario» li usa. Il cruscotto «Oggi» fa ancora una chiamata per classe per lezioni, appello e iscritti.
- CAL-8: `schools.pass_mark` (0087) con `GET`/`POST /school/grade-settings` nel modulo nuovo `school-settings`; il cruscotto segnala le medie sotto la soglia della scuola.
- WEBAPI-7 e WEBAPI-10: `GET /classes/:id/averages` (medie pesate per studente in un periodo, media della classe, quanti sotto la soglia della scuola), `passMark` nella scheda dello studente; la pagina dei voti e la giornata della famiglia non calcolano più medie né soglie.
- WEBAPI-6: `GET /office/today` (modulo nuovo `office`; i genitori mai entrati da una funzione `SECURITY DEFINER` che risponde solo per la scuola corrente, migrazione 0088), usato dalla giornata della segreteria.
- SEC-1: capacità `students.special` per piani, GLO, salute, provvedimenti, religione ed esoneri; il DSGA non li vede; il test che era in `it.skip` ora passa.
- REG-16: un tentativo rifiutato di leggere note sanitarie o piani lascia una riga `…_refused` in `audit_log`, scritta in una transazione propria (`SchoolActions.recordingRefusal`).
- REG-15: la lista di evacuazione segna `hasHealthNote` per chi ha una nota sanitaria in vigore; il contenuto resta a `GET /students/:id/health-notes`.
- AUTH-5: il token di sessione esce dai corpi JSON di `/api/auth/*`; resta nel cookie `HttpOnly` (anche per i client non browser, `docs/auth.md`).
- CAL-7: la presidenza toglie la password a dei ruoli del personale (`schools.password_disabled_roles`, 0089); il contesto di scuola applica la regola; la presidenza non si chiude fuori.
- CAL-3, CAL-4, CAL-5, REG-11: criteri della scuola dall'API (`/school/scrutiny-settings`, `organisation-settings`, `risk-settings`, `hours-settings`, migrazione 0090), usati da scrutinio, convocazioni, uscite, statistiche e monte ore.
- CAL-6: `/school/grade-scale-settings` (grant 0091); i voti già dati non cambiano.
- DEL-3 e PERS-3: regolamento degli organi (`/school/deliberation-settings`) e limiti del CCNL (`/school/staff-leave-settings`) dall'API, migrazione 0092; delibere e sportello del personale li usano.
- PROT-6: registrazioni riservate (0093): numero per tutti, contenuto e documento solo per DS, DSGA, chi registra e chi è indicato; le domande del personale sono riservate di default.
- SEG-4: `POST /students/:id/tax-code` (segreteria) aggiunge o corregge il codice fiscale con motivo; il valore vecchio resta in `audit_log`; poi pagoPA intesta l'avviso.
- AUTH-2: un'identità SPID/CIE trova la persona per codice fiscale (poi per email), non crea utenti, rifiuta un codice fiscale che contraddice l'email; da provare dal vivo con AUTH-1.
- AUTH-6: `POST /school/principal-handover` dal dirigente uscente, con data e decreto, senza sovrapposizioni; nuova scheda AUTH-7 (umano) per la nomina senza uscente.
- REG-2: l'uscita anticipata di un minorenne indica la delega usata (0094); delega di un altro studente, scaduta o di un tutore escluso rifiutata; in `audit_log` solo l'id.
- ALBO-4: un atto pubblicato da una registrazione di protocollo senza impronta propria prende il documento registrato (copia dei byte, stessa impronta); mai quello di una registrazione riservata a cui non si ha accesso.
- DEL-4: `POST /albo/deliberations/:id` pubblica una delibera approvata con il suo testo come documento, una sola volta (`already_published`, anche per la pubblicazione a mano).
- PLAN-3: tabella `student_plan_needs` con RLS (0095, 0096): la segreteria registra che uno studente deve un PEI o un PDP; le scadenze lo contano anche senza versioni; i docenti della classe lo leggono, le famiglie no.
- CAL-1: giorni di lezione aggiuntivi (0097, 0098) per scuola, plesso o classe; il sabato di recupero conta nel calendario, nel monte ore e nel cruscotto, con un orario datato per quel giorno.
- REG-13: tipo di istituto dell'indirizzo (0099) e monte minimo PCTO dello studente (90, 150, 210 ore, L. 145/2018, «Da verificare»).
- REG-12: attività della classe fuori orario (0100, 0101), contate nel monte di orientamento delle classi I e II e non dove valgono le sole ore curricolari.
- PLAN-2: gli allegati di un PEI seguono l'accesso del PEI (famiglia sì, estranei, altri docenti e DSGA no); i tempi di conservazione vanno decisi con il DPO (PLAN-7, umano).
- REG-9: ricorso all'organo di garanzia (0102, 0103) dalla famiglia o dallo studente maggiorenne entro 15 giorni, decisione una volta sola, l'accolto annulla il provvedimento.
- TRIP-2: ore degli accompagnatori fuori orario (0104, 0105), registrate dal docente o dalla presidenza nei giorni dell'uscita approvata, riepilogo per uscita.
- COM-3: il personale si assegna a un plesso (0106, `POST /memberships/:id/campus`); una circolare di plesso con `staff` raggiunge il suo personale e non quello di un altro.
- COM-4: una comunicazione di plesso si legge in classe solo nelle classi di quel plesso (`readableInClass` con il plesso della classe).
- TT-1: un plesso ha le sue campanelle (0107), ora per ora; ritardi, uscite e lista di evacuazione di una sua classe le usano.
- PROT-4: fascicoli (0108, 0109) numerati per classe del titolario e anno senza buchi, con le registrazioni collegate (le riservate senza oggetto), chiusi una volta.
- ALBO-6: un atto dichiara l'impronta dell'originale oltre a quella della versione oscurata (0110); il pubblico scarica solo l'oscurata, l'ufficio entrambe.
- COM-5: la firma del dirigente registra la circolare nel protocollo in uscita nella stessa transazione (`titolarioClass`, classe I.1); la firma digitale del PDF è rinviata con una decisione.
- NOT-1: worker delle notifiche (`apps/api/src/worker.ts`, 0111): consegna una volta sola anche con più copie, salta i tutori esclusi dopo l'evento, riprova fino a 5 volte; trasporto di log finché non ci sono email e push.
- NOT-4: il worker manda il riepilogo all'ora della scuola (0112), un messaggio per persona e canale, saltando chi non può più riceverlo.
- SEG-2: invito in coda all'importazione (0113), link monouso di 3 giorni fatto dal worker all'invio; con il link si sceglie la password una sola volta. Nuova scheda facile SCR-W21 per la pagina della webapp.
- PERS-6: la banca delle ore mostra i debiti aperti dal più vecchio, con la scadenza a due mesi e `expired` dopo; i recuperi (anche in supplenza) pagano prima il più vecchio.
- PERS-4: limiti di ferie e permessi per persona (anzianità, part-time, ore settimanali) dal contratto registrato dalla segreteria, saldo residuo e domanda oltre il saldo rifiutata; migrazioni 0114/0115.
- TXB-1: tetti di spesa dei libri per anno di corso con quota di sforamento, avviso per classe e per anno (proposte comprese); migrazione 0116.
- SEG-3: ritiro entro il 15 marzo fuori dallo scrutinio finale, ritiro tardivo nello scrutinio con l'anno non valido; con l'anno non valido non servono voti, niente media né credito.
- SCR-5: elaborato di cittadinanza per chi è sospeso con 6 in comportamento, valutato dal coordinatore a scrutinio chiuso; l'esito di settembre lo aspetta e lo vuole sufficiente; migrazioni 0117/0118.
- REG-5: gruppo dell'attività alternativa (solo chi l'ha scelta), con il suo docente e il suo appello anche tra più classi (`GET /study-groups/:id/roll-call`).
- CON-1: moduli per entrambi i genitori, ogni genitore risponde per sé, la risposta vale quando tutti accettano o al primo rifiuto; tabella nuova invece di cambiare l'indice esistente; migrazioni 0119/0120.
- TRIP-3: classe fuori per un'uscita solo oltre una quota dei suoi studenti (parametro della scuola, default tutti), accompagnatori assenti nelle altre classi e tra le ore scoperte; la quota resta da decidere con l'umano; migrazione 0121.
- WEBT-1: i test Playwright della webapp (accesso, firma, assenza, voto, axe) girano nel job CI `web-e2e` su un database migrato da zero; i comandi leggono `.env` solo se c'è; provati in locale su 3200/3201 (11 verdi), su GitHub mai eseguiti finché manca il remoto (INF-1).
- NOT-2: il worker manda le notifiche email per SMTP (client minimo sui socket di Node, STARTTLS con certificato verificato, testo senza contenuti dell'atto), tentativi fino a `failed` anche per i riepiloghi; il fornitore UE resta da scegliere.
- TEST-1: test di permesso negato per tutte le 43 righe dell'elenco (73 controlli in 23 file e2e), nessuna chiamata rifiutata risponde 2xx.
- Specifiche eseguibili per le schede `media` (49 su 55): un file e2e per scheda con test saltati
  marcati `// TASK <ID>` (94 test), e la scheda dice «togli lo skip e fallo passare», con i test di
  permesso negato da tenere verdi; CAL-2, REG-4, COM-1, MEE-1, SEG-1 scese a `facile`. Senza
  specifica (non testabili dall'API): OPS-1, STAT-1, MOB-1, CLI-1, PUB-1, TS-1. PAG-2 (difficile)
  ha il contratto dei driver con la suite del partner saltata.
- Revisione chiusa: riepilogo in `docs/security.md`; schede nuove SEC-1 (difficile, con il test
  da sbloccare), TEST-1 (media), TRIP-3 (difficile); NOT-1 con il ricontrollo dei destinatari.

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
- 2026-10-21 — feat(web): SCR-W14 `/organi` (organi dell’anno, prossime sedute, convocazione con ordine del giorno) e `/organi/sedute/[id]` (presenze, verbale scritto punto per punto in versioni, delibera con votazione palese, approvazione del verbale); minutes.ts con test (tolto con WEBAPI-13). Aperta WEBAPI-13. E2e in `admin.e2e.ts`.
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
- 2026-10-21 — merge: integrati in `main` i tre agenti del 21/10 (sicurezza e schede difficili; webapp SCR-W*, WEB-*, WEBT-1; API medie). Dal ramo delle API medie entrano solo le schede che `main` non aveva già: CAL-2, REG-1, REG-4, REG-7, REG-10, REG-14, COM-1, COM-2, MEE-1 (MEE-2 a metà), TT-3, REC-1, TRIP-1, SEG-1, RUO-1, RUO-2, PERS-7, PLAN-1, PROT-2, PROT-3, ALBO-3, ALBO-5, STO-2, PAG-4, PAG-5, PAG-7, SCR-4, WEBAPI-16. Le WEBAPI-1–10, API-1/2, ALBO-1/2 e RUO-3 erano state fatte due volte: resta la versione di `main`. Tolte le specifiche saltate delle schede chiuse; 23 schede passano a `difficile` perché vogliono una migrazione (motivo nella scheda). Aperte: PROT-7, PROT-8, SCR-W18 (sbloccata), WEBAPI-11–15, 17, 18.
- 2026-10-21 — feat(web): PWA-1 icone PNG 192/512 (`any` e `maskable`) nel manifest, generate da `icon.svg`; fatta da OpenCode con Nemotron come prova d'accettazione dei modelli gratuiti (commit fatto con `pnpm check` rosso per il bug di `storage/`, poi corretto). Le icone maskable non hanno il margine di sicurezza: PWA-2.
- 2026-10-21 — fix(api): il titolario si completa dal predefinito quando un caso d'uso protocolla da solo (una circolare firmata bloccava le domande del personale); fix(web): le pagine pubbliche chiamano l'API senza cookie (il CORS aperto delle rotte pubbliche le rifiutava). E2e: 35 su 35.
- 2026-10-22 — test(api): accesso SPID completo via OIDC contro un provider finto (`apps/api/test/fake-oidc.ts`, 3 test); fix(api): l'identità SPID/CIE si collega anche alla persona con email non verificata (prima ogni primo accesso dava `account_not_linked`). AUTH-4 ha i passi dell'adesione, da verificare. Restano AUTH-1 (lato SAML) e AUTH-4 (adesione).
- 2026-10-23 — feat(api): WEBAPI-11 componenti di un gruppo di classe (`GET /study-groups/:id/members`) e uscita dal gruppo (`POST /study-groups/:id/members/remove`, riga tolta con `audit_log`: decisione del 23/10); la pagina `/segreteria/gruppi` mostra i componenti e li toglie. Test: `apps/api/src/structure/study-groups.e2e.test.ts` (3).
- 2026-10-23 — feat(api): WEBAPI-12 `GET /me/school` dà anche nome e codice meccanografico della scuola; `/segreteria/albo` e `/segreteria/trasparenza` mostrano il collegamento pubblico `/scuole/<codice>/…` con «Copia il collegamento» (`apps/web/src/components/public-link.tsx`). Test: `apps/api/src/me/me-school.e2e.test.ts` (1).
- 2026-10-23 — feat(api): WEBAPI-13 verbale delle sedute per punto all’ordine del giorno (`POST /body-meetings/:id/minutes` con `points`); l’API compone il testo unico che è l’atto e restituisce `points` solo per un testo che si ricompone uguale (`minutesOfPoints`, `pointsOfMinutes` in `packages/domain/src/bodies.ts`), `null` per un testo unico, che la seduta mostra a parte. Niente migrazione. Tolto il ripiego della web (minutes.ts). Test: 2 di dominio, 1 e2e in `bodies.e2e.test.ts`.
- 2026-10-23 — feat(api): WEBAPI-14 studenti di cui sono tutor PFI (`GET /me/pfi-tutees?schoolYearId=`) e tutti i tutor dell’anno per chi ha `students.special` (`GET /pfi-tutors?schoolYearId=`), con la classe dell’anno; `/pfi` fa una chiamata sola invece di una per studente, gli iscritti si leggono solo nella nomina. Test: 1 e2e in `plan-cycle.e2e.test.ts`.
- 2026-10-23 — feat(web): stile più denso e senza serif su richiesta dell'umano: Inter ovunque, base 14 px, pulsanti 32 px e campi 34 px, icone Lucide nella barra laterale, skeleton nei caricamenti (`Loading`, `(app)/loading.tsx`, guscio della sessione), freccia delle select disegnata e staccata dal bordo. Resta: `var(--serif)` in `organi/sedute/[id]` (ricade su Inter).
- 2026-10-23 — feat(api): WEBAPI-15 indirizzo e plesso di una classe già creata (`POST /classes/:id/course`, con i valori di prima in `audit_log`); in «Classi e cattedre» il pulsante «Indirizzo e plesso», e la scuola di prova degli e2e non scrive più nel database per rendere professionale la classe. Test: `apps/api/src/structure/class-course.e2e.test.ts` (2).
- 2026-10-23 — feat(api): WEBAPI-17 moduli e consensi di uno studente (`GET /students/:id/consent-requests`, con modulo, risposta, chi ha risposto e quando, per l’amministrazione) ed elenco dei moduli con le risposte (`GET /consent-forms`); la scheda della segreteria mostra tutti i moduli dello studente invece delle sole uscite della classe. Nuova scheda SCR-W22 (facile) per la pagina che elenca i moduli. Test: 1 e2e in `consents.e2e.test.ts`.
- 2026-10-23 — feat(api): WEBAPI-18 parametri della scuola in lettura: `GET /school/assessment-limits` (con la delibera che li ha fissati), `GET /school/guardian-settings`, `GET /school/messaging-settings` (anche per le famiglie), uno per modulo come gli altri `GET /school/*-settings` invece di un solo `GET /school/settings`; il calendario si leggeva già in `GET /school-years/:id/calendar`. `/segreteria/parametri` e «Orari dei messaggi» partono dai valori in vigore. Test: 3 e2e nei file di delibere, famiglie e messaggi.
- 2026-11-08 — HYB-1: mattoni comuni dei flussi ibridi carta/registro: `paper-or-register.ts` (dominio e contratti), `paperRecordColumns()`/`standingRecordIndex()`, `apps/api/src/common/paper-records.ts` nell'API, `PrintSheet` A4 nella web, con «Stampato il … alle …» preso all'evento `beforeprint` (vale anche Ctrl+P) e non al caricamento della pagina; SUB-7 migrato sopra senza cambiare comportamento (test invariati, SQL di 0192 identico, `drizzle-kit generate` non trova nulla); regola in AGENTS.md §7. Corretto anche il nome accessibile di «Togli il segno» nelle supplenze (WCAG 2.5.3, l'e2e di SUB-7 falliva). Nessuna migrazione. Test: dominio +7, db +1 (senza database), web +4. Aperto: HYB-2…HYB-11; l'e2e «bozza dell'orario» fallisce, non legato a HYB-1.
- 2026-11-08 — HYB-2: moduli e uscite tra carta e registro: la scuola sceglie dove si risponde ai
  moduli (`consent-channel-settings`), la segreteria stampa i tagliandi e registra quelli firmati
  (`consent_paper_answers`, `respondent_role` `paper`, annullabili, scansione) che contano per i
  partecipanti autorizzati; chi può firmare si calcola alla data scritta sul foglio
  (`paper-signers?on=`, come la registrazione); obbligo di vigilanza degli accompagnatori nel
  registro o sul foglio, atteso dall'approvazione (`trip-settings`); elenco stampabile per
  l'agenzia. Migrazioni 0259-0260. Test: dominio +11, web +4, db 5, api e2e 9.
  Aperto: scansione del foglio degli accompagnatori, firmatari non registrati come utenti, stampa
  da provare nel browser.
- 2026-11-08 — HYB-3: circolari tra carta e registro: la scuola sceglie dove si prende visione e
  si dichiara l'adesione (`circularAcknowledgement`, `circularAdhesion`, all'inizio `both`), foglio
  firme stampabile con le colonne dello sciopero, «firmato sul foglio» (`communication_paper_reads`,
  annullabile con motivo), adesioni raccolte su carta (`communication_adhesions.recorded_by`),
  riepiloghi divisi registro/carta, sollecito non a chi ha firmato, scansione `circular_sheet`
  (per uno sciopero solo chi ha `staff.admin`, la finestra lo dice). Migrazioni 0261-0262. Test:
  dominio +9, web +2, db +4, api e2e +9; `pnpm check` verde: dominio 799, db 244, api 908, web 31.
  Aperto: adesione su carta dopo la scadenza, nuova dichiarazione su carta dopo quella nel
  registro, stampa da provare nel browser.
- 2026-11-08 — HYB-4: giustificazioni dal libretto o dal registro, la scuola sceglie
  (`justificationChannel` in `REGISTER`, blocco in `/segreteria/parametri`); il docente registra
  il libretto o il modulo con chi ha firmato e la data (`channel`, `paper_document`,
  `signed_by_guardian_id`, `signed_by_student`, `signed_on`), annulla con motivo
  (`POST justifications/:id/cancel`), allega la scansione dalla finestra «Libretto» (allegato
  `justification`, aggiunto all'integrazione del 9/11); modulo stampabile con le assenze già
  scritte; con il solo libretto la famiglia non ha «Giustifica», con il solo registro
  `paper_justification_disabled`. Migrazioni 0263-0264. Test: dominio +9, db +5, web +4, api e2e
  +7; `pnpm check` verde: dominio 808, db 249, api 918, web 35. Aperto: `/oggi` non dice se una
  giustificazione viene dal libretto, motivi `REASONS` fissi nella web, date senza anno nel
  modulo stampato, nessun e2e Playwright.
- 2026-11-08 — HYB-5: delega al ritiro, permesso permanente e uscita anticipata del giorno nel
  registro o su carta, a scelta della scuola (`/school/family-act-settings`, blocco in
  `/segreteria/parametri`); moduli stampabili; la segreteria registra il modulo firmato con il
  genitore firmatario, la data e la scansione; la famiglia chiede permessi e uscite in
  `/famiglia/[sid]/permessi`, la presidenza o il docente decide, l'uscita cita la richiesta.
  Tabelle `standing_permission_requests`, `early_exit_requests`, colonne nuove in `schools`,
  `pickup_delegations`, `attendance_events`. Migrazioni 0265-0266. All'integrazione del 9/11
  dalla revisione: una decisione o un ritiro si prendono una volta sola anche con due richieste
  insieme (il servizio controlla le righe aggiornate e annulla tutto l'atto, permesso compreso;
  trigger `registro_guard_family_request_decision`; e2e delle due concessioni insieme); la
  segreteria non vede il modulo di carta della delega se la scuola usa solo il registro, e le
  deleghe date dalla segreteria non si dicono più «date dal genitore». `pnpm check` verde:
  dominio 817, db 254, api 928, web 37, client 15. Aperto: notifiche delle richieste, delega
  scelta all'uscita dal riquadro del registro, testo dei moduli da approvare, nessun e2e
  Playwright.
- 2026-11-08 — HYB-6: PEI, PDP, PFI e PFP firmati nel registro o su carta, a scelta della scuola
  per ciascun piano (`GET/POST school/plan-signature-channel-settings`, blocco «Firme di PEI, PDP,
  PFI e PFP» in `/segreteria/parametri`, anche «una firma basta» o «tutte»);
  `student_plan_paper_signatures` con la data del foglio, annullabile; firma nel registro
  annullabile con motivo; stato per firmatario nella scheda del piano, stampa della versione
  approvata, «firmato» nel riepilogo dello studente. Integrata il 9/11 sopra PLAN-5 e PLAN-8:
  endpoint e gruppo propri accanto a `plan-signature-settings` (chi firma per un maggiorenne),
  ruolo del firmatario `self` di PLAN-5 al posto di un nuovo `student`, firmatari attesi come
  `planSignerRole` (studente maggiorenne compreso), canale anche per il PFP; corretto il test db
  che creava due volte la stessa versione e l'e2e delle misure (`signed`). Migrazioni 0267-0268.
  `pnpm check` verde: dominio 826, db 258, api 936, web 40, client 15. Aperto: componenti del GLO
  sul foglio stampato, quante firme vuole un PEI (parametro `quorum`), e2e Playwright non
  rilanciato (API di sviluppo spenta).
- 2026-11-09 — HYB-7 (fatta l'8/11, integrata il 9/11): organi collegiali e scrutini tra carta e
  registro: scelta della scuola (`GET/POST school/collegial-signature-settings`, blocco in
  Parametri), «Sono presente» con un tocco e foglio presenze stampabile, presenze dal foglio firmato
  (`meeting_attendance.source`, accanto alle entrate e uscite per punto di DEL-2), firme di
  presidente e segretario sui verbali e del consiglio sul tabellone, nel registro o «firmato su
  carta» con data e scansione; la prima firma chiude il verbale. All'integrazione: presidente solo
  chi presiede o la presidenza (`chair_signer_required`, mai la segreteria), `boardTeachersSign`
  falso rifiuta la firma dei docenti (`teachers_do_not_sign`); il gruppo nuovo dell'e2e dei criteri
  lascia le presenze nel registro per non rompere il test del quorum. Migrazioni 0269-0270.
  `pnpm check` verde: dominio 838, db 263, api 943, web 42, client 15. Aperto: firma con SPID/CIE o
  firma qualificata, segretario della seduta scelto in riunione, e2e Playwright delle stampe.
- 2026-11-09 — HYB-8: provvedimenti e note tra carta e registro. La scuola sceglie
  (`GET/POST school/discipline-paper-settings`, blocco «Provvedimenti e note: registro e carta» in
  Parametri) per presa visione, ricorso e «visto» delle note: registro, carta o tutti e due.
  Presa visione e «visto» nel registro con data e ora (famiglia, scheda «oggi»); lettera
  stampabile con ricevuta, «consegnato e firmato», ricorso su carta o PEC con il giorno di
  presentazione (conta per il termine), «visto sul diario» del docente, tutti annullabili con
  motivo; scansioni come allegati. 4 tabelle nuove, 2 colonne ai ricorsi, 4 a `schools`.
  Migrazioni 0271-0272. `pnpm check` verde con il database: dominio 853, db 269, api 954, web 45,
  client 15. Aperto: ricorso della famiglia dalla webapp, schermata per decidere i ricorsi,
  promemoria dei provvedimenti senza presa visione, e2e Playwright.
- 2026-11-09 — HYB-9: domande del personale su carta. `POST staff-requests/paper` (la segreteria
  registra il modulo per la persona con la data di consegna, che conta per il preavviso),
  `GET staff-requests/paper` (quelle di carta e, se la scuola decide su carta, anche quelle del
  registro in attesa), `POST staff-requests/:id/paper-decision` (decisa su carta con decisore e
  data), `cancel-paper`; scelta della scuola `submissionChannel`/`decisionChannel` in
  `staff-leave-settings` (iniziale entrambi) con blocco in `/segreteria/parametri`; modulo
  stampabile per tipo con il saldo in `/personale` e `/segreteria/personale`; se la scuola decide
  solo su carta la pagina di decisione non mostra Accogli/Respingi. All'integrazione unito con
  PERS-11 (certificati) e PERS-12 (decreti: per una domanda di carta il decreto cita il giorno di
  consegna). Migrazioni 0273-0274 (6 colonne di `staff_requests`, 2 di `schools`, grant).
  `pnpm check` verde con il database (e2e `hyb-9` 6 casi). Aperto: annullare una malattia o uno
  sciopero registrati da carta per errore (vincolo non additivo, decide l'umano), stampa di una
  domanda già presentata con il protocollo.
- 2026-11-09 — HYB-10: colloqui e pagella ibridi. Il docente (nei suoi orari) o la segreteria
  prenotano per un genitore (`guardianId`, notifica e promemoria al genitore, `booked_by`),
  elenco del giorno stampabile con colonna firma (`GET meeting-bookings?date=`), «colloquio
  avvenuto» (`POST meeting-bookings/:id/held`); presa visione della pagella nel registro, consegna
  firmata registrata dalla segreteria (annullabile, scansione `report_card_receipt`; può firmare
  anche lo studente maggiorenne, `studentUserId` in `GET students/:id/guardians`), riepilogo
  della classe (`GET scrutinies/:id/report-card-receipts`); scelte della scuola
  `GET/POST /school/meeting-report-card-settings` (rinominato all'integrazione: `family-act-settings`
  era di HYB-5; all'inizio `both`), «Prenota per una famiglia» nascosto se prenota solo la famiglia.
  Migrazioni 0275-0276 (due tabelle, tre colonne su `meeting_bookings`, due su `schools`, guardia di
  `held_at`). `pnpm check` verde con il database (db +5, e2e `hyb-10`). Aperto: chi conferma la
  pagella del maggiorenne (scelta in più?), «avvenuto» non si annulla, il coordinatore non registra
  la consegna, nessuna notifica al genitore quando il personale disdice, nessun e2e Playwright delle
  nuove schermate.
- 2026-11-09 — HYB-11: registro di classe su carta: scelta della scuola (firma delle ore, appello
  di evacuazione) in `/segreteria/parametri`; foglio del giorno stampabile nella scheda «Ore» della
  classe; «firmata sul foglio» registrata dalla segreteria, annullabile, conta nei cruscotti senza
  diventare la firma del docente; scansione del foglio; appello al punto di raccolta salvato dal
  docente o dal foglio spuntato, collegato alla prova di evacuazione, riepilogo dell'anno in
  `/statistiche`. Migrazioni 0277-0278 (tre tabelle, due colonne di `schools`, due tipi di
  allegato). Corretti alla revisione: il docente con il ruolo finito non si segna sul foglio, gli
  appelli di un periodo si leggono solo per i giorni in cui si aveva la classe. `pnpm check` verde
  con il database (dominio +9, web +2, db +5, e2e `hyb-11` 11). Aperto: argomento del foglio non
  trascritto, ora non controllata sull'orario del docente, `/oggi` con la sola carta da
  confermare, nessun e2e Playwright delle nuove schermate.
- 2026-11-09 — REG-9 «Nelle mie ore» (fatta l'8/11): `subjectAbsences` nel dominio (14 test),
  `GET students/:id/subject-absences` e `GET classes/:id/subject-absences` (il docente solo le sue
  materie, 403 `not_your_subject`; famiglie 403 `staff_only`), scelta della scuola
  `subject-absence-settings` in `/segreteria/parametri`; blocco in cima alla scheda dello studente
  con elenco stampabile e tabella per materia, ore perse sul nome nell'appello e nei voti, ore per
  materia nella pagella (web e PDF). Migrazioni 0279-0280 (tre colonne di `schools`, grant di
  colonna). Corretto alla revisione: commento TT-2 tornato sopra il suo schema nei contratti.
  `pnpm check` verde con il database (e2e `reg-9` 5, `outcomes` 6). Aperto: famiglie, tabellone e
  proposta di voto dello scrutinio, statistiche per materia.
- 2026-11-18 — Strumenti separati e compositore collegato: sottomodulo `tools/verifiche` a c7f2a9e
  («Collega il registro» e «Manda al registro» in «Correggi», PRV-2 secondo passo, fatto nel suo
  repository). PRV-1 controllata: i file di oggi del compositore (`soloLettere`, formule LaTeX di
  MathLive, BOM) passano il controllo del `.json`, nessuna correzione. Indicazione dell'umano del
  18/11: verifica, supplenze e genera orario anche come strumenti a sé, collegati con l'accesso
  OAuth di PRV-2; piano `docs/plans/2026-11-18-strumenti-separati.md`, schede TOOL-1, TOOL-2, TOOL-3
  (P1), sezione in `docs/architecture.md`. Aperto: giro completo PRV-2 dal vivo, le tre schede.
