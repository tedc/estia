# Note per l'integrazione: ramo lane/lezioni (22/11)

Schede LEZ-1 e LEZ-2 del piano `docs/plans/2026-11-21-lezioni.md` (fase 2, il pacchetto puro: non aspetta
TOOL-48, decisione LEZ-20). Nessuna migrazione, nessuna tabella, nessun prefisso di id nuovo. Check con
`TURBO_FORCE=true pnpm check` verde sul database `registro_test_lezioni`.

## Fuori scheda: il foglio delle supplenze di domenica

`apps/api/src/cover-sheet/cover-sheet.e2e.test.ts` falliva di domenica (5 test): il foglio è del giorno e la
scuola di prova ha le lezioni da lunedì a sabato (`lesson_weekdays` iniziale), quindi di domenica non ci sono
ore. La suite ora si salta di domenica, come già fuori dall'anno 2026/27. Stesso problema già noto per gli e2e
della webapp in `docs/known-issues.md`; l'integratore può aggiungere lì una riga per l'API.

## Instabile: `apps/api/src/scrutiny/outcomes.e2e.test.ts`

In un `TURBO_FORCE=true pnpm check` su tre il test è fallito (3 test: PDF tronco in `expectAccessiblePdf`, poi
400 al posto di 403 nei test che seguono); da solo passa tre volte su tre e il check dopo è verde. Non tocca
questo ramo: da segnalare in `docs/known-issues.md`.

## LEZ-1: il pacchetto `lesson-deck`, modello e file v1

- **Che cosa**: il pacchetto puro `packages/lesson-deck` (L0, niente dipendenze né built-in): tipi `LessonDeck`,
  `Slide`, `ImageRef`, `CardTemplate` del piano §4 (enumerati `LESSON_*` aperti: chi legge tiene un valore
  sconosciuto come testo); file v1 con `toFile`, `fromFile`, `migrate` (formato più nuovo o sconosciuto
  rifiutato con un messaggio; una slide senza id riceve un id stabile ricavato dal titolo; un gioco di un tipo
  sconosciuto si toglie con un avviso), `parseDeck` che dice il posto dell'errore. Lo zod `LessonDeckSchema` e
  `CardTemplateSchema` in `packages/contracts/src/lesson-deck.ts` leggono come `fromFile` dopo `migrate`.
- **File**: `packages/lesson-deck/` (package.json, tsconfig, AGENTS.md e il link CLAUDE.md, src/model.ts,
  src/file.ts, src/sample.ts, src/fake-decks.ts, src/index.ts, src/file.test.ts);
  `packages/contracts/src/lesson-deck.ts` e `packages/contracts/src/index.ts`; regole `lesson-deck-is-pure` e
  `domain-ignores-lesson-deck` in `.dependency-cruiser.cjs`; `docs/architecture.md` (livelli e strumenti);
  `AGENTS.md` (mappa); `docs/formats/lezioni.md` (nuovo); i due Dockerfile (il manifest del pacchetto).
- **Test**: 17 in `packages/lesson-deck/src/file.test.ts`: 42 presentazioni inventate passano da file e
  tornano uguali; formato 2, mancante, non numero e JSON rotto rifiutati con il messaggio; id stabili e uguali a
  ogni lettura, anche spostando le slide; id doppi rifiutati; valori sconosciuti tenuti; chiavi sconosciute
  tolte; l'esempio di `docs/formats/lezioni.md` si legge senza avvisi; lo zod ha gli stessi elenchi, accetta le
  stesse presentazioni (anche parziali) leggendole uguali e rifiuta gli stessi 19 file rotti; il tipo dedotto
  dallo zod è un `LessonDeck`. `pnpm layers` verde (verificato che un `node:path` nel pacchetto è rifiutato).
- **Riga del diario**: `22/11 · LEZ-1: packages/lesson-deck (L0 puro, regola lesson-deck-is-pure): modello della
  presentazione, file v1 con migrate e id stabili, zod LessonDeckSchema in contracts tenuto d'accordo da un
  test, formato in docs/formats/lezioni.md; 17 test. Aperti: LEZ-3, LEZ-4, LEZ-5.`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-1.
- **Decisione** (da `docs/decisions.md`, 2026-11-22, «Lezioni: il file v1»): il file di una presentazione è il
  JSON della presentazione stessa con `format: 1` in testa (l'involucro `estia-tool` lo aggiunge lo strumento da
  solo); chi legge è indulgente dove è sicuro (testi ed elenchi mancanti vuoti, licenza mancante `unknown`, base
  mancante `none`), tiene i valori sconosciuti degli enumerati e toglie le chiavi sconosciute; una slide senza
  id riceve un id dal titolo (FNV-1a), così lo stesso file ha sempre gli stessi id e due file senza id della
  stessa lezione si uniscono per slide. Gli enumerati sono scritti due volte (pacchetto puro e contracts, che
  non possono importarsi) e un test li confronta. `packages/domain` non importa il pacchetto (regola
  `domain-ignores-lesson-deck`).

## LEZ-2: la proiezione toglie le note, per tipo

- **Che cosa**: `projectSlide(slide, audience)` e `projectDeck(deck, audience)` con `audience` fra `wall`,
  `students`, `families` (`LESSON_AUDIENCES`): tolgono le note (testo di studio, note private, pagine della slide
  e della presentazione), le slide nascoste, `deckId`, `basedOn`, `preset` e `pickedBy`; con la didascalia
  rinviata il muro perde didascalia, autore, attribuzione e fonte. Immagini come nella tabella del piano §4:
  alle famiglie un'immagine art. 70-bis è un segnaposto con la didascalia; agli studenti e alle famiglie
  un'immagine con licenza sconosciuta (anche un valore che questa versione non conosce) o base «nessuna» non
  esce, e i giochi che la indicavano puntano a `null`. Aiuti per LEZ-19: `knownLicence`, `knownBasis`,
  `imageMayLeaveClassroom`. `ProjectedDeckSchema` (zod `strictObject` a ogni livello, nessun campo delle
  note) in `packages/contracts/src/lesson-deck.ts`.
- **File**: `packages/lesson-deck/src/project.ts` e `packages/lesson-deck/src/project.test.ts` (nuovi),
  `packages/lesson-deck/src/index.ts`, `packages/lesson-deck/AGENTS.md`; `packages/contracts/src/lesson-deck.ts`;
  `docs/formats/lezioni.md` (la tabella della proiezione); `docs/architecture.md`.
- **Test**: 10 in `packages/lesson-deck/src/project.test.ts`: su 60 presentazioni inventate con ogni campo
  pieno, per i tre tipi, nel JSON proiettato non c'è nessuna chiave `notes`, `study`, `private`, `pages`, a
  nessuna profondità, né i loro testi; slide nascoste tolte; didascalia rinviata solo sul muro; segnaposto
  art. 70-bis solo alle famiglie; licenza sconosciuta o base «nessuna» solo sul muro; indici dei giochi
  rifatti; la presentazione non cambia; `ProjectedDeckSchema` accetta ogni proiezione e la rilegge uguale, e
  rifiuta un campo in più in cima, nella slide, nell'immagine e nella pausa. Pacchetto: 27 test.
- **Riga del diario**: `22/11 · LEZ-2: projectSlide e projectDeck (muro, studenti, famiglie) tolgono note,
  pagine e slide nascoste; immagini per la tabella del piano §4 (segnaposto art. 70-bis alle famiglie, licenza
  sconosciuta o base nessuna solo sul muro); ProjectedDeckSchema stretto in contracts; 10 test. Aperti: LEZ-3,
  LEZ-4, LEZ-5; la vista degli studenti è LEZ-19.`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-2.
- **Decisione** (2026-11-22, «Lezioni: che cosa esce dalla Regia»): la proiezione è un tipo a sé, non la
  presentazione con dei campi vuoti: chi la riceve non ha mai le chiavi delle note, e lo zod stretto lo
  controlla. Un valore sconosciuto della licenza si legge come `unknown` e della base come `none`, quindi esce
  solo sul muro. Sul muro con la didascalia rinviata va via anche la fonte (può dire l'autore); il testo
  alternativo resta vuoto finché la Regia non la mostra. Le pause (con la risposta) e le risorse restano nella
  proiezione: la Regia sceglie quando mostrare la risposta, LEZ-19 potrà toglierla agli studenti se serve.

## LEZ-4: forma canonica, differenze e unione per slide

- **Che cosa**: `packages/lesson-deck/src/merge.ts`. `canonicalDeck(deck)` e `canonicalJson(deck)`: chiavi
  ordinate; `null`, assenti, `""`, `false`, `[]` e `{}` tolti dagli oggetti; `\r\n` in `\n`; dentro un elenco
  gli elementi restano al loro posto (i giochi puntano alle immagini per indice); `deckId` e `basedOn` fuori.
  Niente hash nel pacchetto: l'impronta è lo SHA-256 di `canonicalJson` nell'API (LEZ-6, con il test che
  confronta `node:crypto` e WebCrypto). `diffDecks(a, b)`: elenco di `{kind, slideId, field, label}` letto in
  italiano («presentazione · titolo», «slide 3 · testo di studio», «slide 5 aggiunta», «slide 4 tolta»,
  «slide 2 spostata», con la sottosequenza comune più lunga per le spostate). `mergeDecks(base, mine, theirs,
  choices?)`: unione per id di slide e campo per campo (`SLIDE_FIELDS`, le note per riquadro), campi della
  presentazione (`DECK_FIELDS`), ordine (vince la parte che ha spostato; tutte e due diversamente:
  `deck:order`), slide aggiunte messe dopo quella che seguivano, slide tolte da una parte e intatte
  dall'altra tolte. Conflitti con id stabile (`s3:notes.study`, `s3:slide`, `deck:title`, `deck:order`),
  `reason` fra `both_changed`, `removed_and_changed`, `teacher_image_removed`, le scelte possibili e quella
  applicata (`chosen`). Scelte `MERGE_CHOICE_LABELS`: «mio», «l’altro», «tutti e due nella regia» (testi:
  il testo dell'altra parte va nella regia della slide con «[Dall’altra versione · campo]»; elenchi: uniti
  senza doppi; immagini: unite per `source|ref`); campi non di testo e campi della presentazione: solo mio e
  l'altro. Un'immagine `pickedBy: 'teacher'` non cade mai da sola: se l'unione la perderebbe è un conflitto
  `teacher_image_removed`, e finché il docente non sceglie valgono le immagini delle due parti; una slide con
  un'immagine del docente tolta dall'altra parte resta finché il docente non sceglie.
- **File**: `packages/lesson-deck/src/merge.ts` e `packages/lesson-deck/src/merge.test.ts` (nuovi),
  `packages/lesson-deck/src/index.ts`, `packages/lesson-deck/AGENTS.md`, `packages/lesson-deck/package.json`
  (descrizione); `docs/formats/lezioni.md` (sezione «Forma canonica, differenze e unione»);
  `docs/architecture.md`.
- **Test**: 29 in `packages/lesson-deck/src/merge.test.ts`: forma canonica (ordine delle chiavi, vuoti
  scritti in modi diversi, `\r\n`, zero e `true` tenuti, posizioni negli elenchi, `deckId`/`basedOn` fuori,
  30 presentazioni inventate diverse appena cambia il testo di studio); differenze in parole; unione di slide
  diverse e di campi diversi della stessa slide da sole; stesso campo, stessa slide: conflitto con le tre
  scelte e ognuna applicata; elenchi uniti; campi non di testo con due scelte; conflitto di un campo della
  presentazione; l'immagine del docente tolta dall'altra parte (l'incidente del 21/09) e il contrario; slide
  aggiunte, tolte, tolte e cambiate, tolte con un'immagine del docente, spostate, ordine cambiato dalle due
  parti, stessa slide aggiunta dalle due parti; con l'altra parte intatta l'unione è la mia presentazione
  (30 casi); su 40 terne inventate nessuna immagine del docente si perde; le tre presentazioni lette non
  cambiano. Pacchetto: 56 test.
- **Riga del diario**: `22/11 · LEZ-4: canonicalDeck/canonicalJson (l'impronta la calcola l'API, LEZ-6),
  diffDecks in parole, mergeDecks per id di slide e campo per campo con conflitti a id stabile e le scelte mio,
  l'altro, tutti e due nella regia; un'immagine scelta dal docente non cade mai da sola; 29 test. Aperti:
  LEZ-3, LEZ-5, LEZ-6 (impronta e test node:crypto = WebCrypto).`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-4.
- **Decisione** (2026-11-22, «Lezioni: come si uniscono due versioni»): si unisce per id di slide e campo per
  campo, con le note divise per riquadro (testo di studio, regia, parlato, domande, date, approfondimenti,
  collegamenti, pagine). Un conflitto non ferma mai l'unione: `mergeDecks` restituisce sempre una
  presentazione intera con la scelta prudente applicata (il testo del docente, `mine`; per le immagini del
  docente le immagini delle due parti; una slide tolta da una parte e cambiata dall'altra resta) e l'elenco dei
  conflitti da chiedere; le risposte si ripassano per id. «Tutti e due nella regia» per un testo tiene il mio
  e mette quello dell'altra parte nella regia della slide, che il docente legge in Regia; per gli elenchi li
  unisce; per i campi che non sono testo (mossa, minuti, scheda, pausa, gioco) e per i campi della
  presentazione non c'è. L'identità di un'immagine è `source|ref`. L'ordine segue la parte che ha spostato le
  slide. Il caso «una parte ha tolto un'immagine del docente» vale anche quando l'ha tolta il docente stesso
  dalla sua parte: chi salva risponde «mio» e l'immagine va via, ma mai senza una domanda. Limite noto: se le
  immagini vengono da una parte e il gioco dall'altra, gli indici del gioco possono puntare a un'altra
  immagine (la proiezione li porta a `null` fuori misura); se serve, LEZ-3 lo segnala come controllo.

## LEZ-5: i messaggi fra Regia e proiezione, un riduttore puro

- **Che cosa**: `packages/lesson-deck/src/presenter.ts`. Lo stato `PresenterState` (`index` fra le slide non
  nascoste, cioè nella presentazione proiettata, `slideId`, `black`, `scale`, `zoom`, `game` con carte
  scoperte e mani contate). Messaggi `FromRegia` («stato», «chiudo») e `FromProjector` («chiedo» `ask`,
  «presente» `present`, «vai» `go`, «corpo» `scale`, «zoom», «scopri» `reveal`, «chiudo» `close`).
  `reducePresenter(state, command, deck)` con i comandi della Regia (`go`, `goTo`, `black`, `scale`, `zoom`,
  `zoomNext`, `reveal`, `revealAll`, `vote`, `sync`): il cambio di slide salta le nascoste e azzera zoom e
  gioco, la linea del tempo parte con la prima tappa scoperta, nero e corpo restano (sono dell'aula), il corpo
  sta fra `SCALE_MIN` 0,7 e `SCALE_MAX` 1,8, lo zoom gira fra slide, immagine e dettagli; un comando che non
  cambia niente restituisce lo stesso stato; `sync` segue la stessa slide se la presentazione cambia sotto.
  `regiaReceive(message)` fa di una richiesta della proiezione una proposta (`proposal`) che la Regia applica
  con il riduttore, dice se rispondere con lo stato (`reply` a «chiedo») e se il proiettore è vivo o andato
  (`beat`). `projectorReceive(view, message)`: la proiezione prende solo lo stato della Regia («in attesa della
  Regia», collegata, chiusa). `linkStatus(lastBeat, now)`: «collegato» o «spento», con `HEARTBEAT_MS` 2500 e
  `SILENCE_MS` 7000 come in arthistory (soglia passabile come parametro). `parseFromProjector` e
  `parseFromRegia` leggono il canale e fanno passare solo i campi noti.
- **File**: `packages/lesson-deck/src/presenter.ts` e `packages/lesson-deck/src/presenter.test.ts` (nuovi),
  `packages/lesson-deck/src/index.ts`, `packages/lesson-deck/AGENTS.md`, `packages/lesson-deck/package.json`
  (descrizione); `docs/architecture.md`.
- **Test**: 18 in `packages/lesson-deck/src/presenter.test.ts`: partenza sulla prima slide mostrata; avanti e
  indietro saltando le nascoste, fermi ai bordi; `goTo` per id (da una nascosta alla successiva mostrata, o la
  precedente se è in fondo); nero; corpo fra 0,7 e 1,8; zoom che gira fra immagine e dettagli; carte scoperte,
  tutte, mani contate; il cambio di slide azzera zoom e gioco e la linea del tempo parte dalla prima tappa,
  nero e corpo restano; `sync` con slide aggiunte e tolte; presentazione senza slide; lo stato letto non
  cambia; una richiesta della proiezione non cambia lo stato finché la Regia non la applica e manda lo stato;
  ogni richiesta e la sua proposta; «chiedo», «presente», «chiudo»; la proiezione in attesa e alla chiusura
  della Regia; il battito con le soglie; i messaggi malformati rifiutati e i campi in più tolti. Pacchetto: 74
  test.
- **Riga del diario**: `22/11 · LEZ-5: presenter.ts in packages/lesson-deck: stato e messaggi fra Regia e
  proiezione, reducePresenter (salta le nascoste, azzera zoom e gioco a ogni slide, linea del tempo con la
  prima tappa, corpo 0,7-1,8), le richieste del muro come proposte, battito 2,5 s e 7 s, lettura del canale;
  18 test. Aperti: LEZ-3 e le schermate (Regia e proiezione nell'app).`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-5.
- **Decisione** (2026-11-22, «Lezioni: la Regia decide, il muro chiede»): lo stato della lezione in aula sta
  nella Regia e cambia solo con `reducePresenter`; la proiezione manda richieste che diventano proposte e non
  cambia mai la sua vista da sola, così le frecce sul muro funzionano anche col fuoco sulla finestra sbagliata
  senza due fonti di verità. L'indice conta le slide non nascoste (quelle della presentazione proiettata, che
  non ha le nascoste) e lo stato porta anche `slideId`, così una modifica in diretta non fa saltare la classe a
  un'altra slide. Nero e corpo sono dell'aula e restano al cambio di slide; zoom e gioco no. I nomi dei messaggi
  sono in inglese nel codice (`ask`, `present`, `go`, `scale`, `zoom`, `reveal`, `close`); «scopri tutto» e
  il voto restano comandi della Regia, non richieste del muro, come chiede la scheda. Il racconto con la voce e
  la risorsa proiettata di arthistory restano fuori (fasi successive).

## LEZ-3: i controlli come dati, i preset e le regole del docente

- **Che cosa**: `checkDeck(deck, rules)` e `checkFile(file, rules)` danno `{code, severity, slideId, field,
  message}` con `severity` `advice` o `needed_to_publish`; 35 codici stabili in `LESSON_CHECK_CODES` (si
  aggiungono in fondo). Solo `LESSON_PUBLISH_CHECKS` (`file_invalid`, `image_basis_missing`,
  `image_licence_unknown`) servono per pubblicare, e nessuno strato li spegne; `canPublish(checks)`. Un file
  rotto è un solo controllo `file_invalid` con il posto in `field` quando il lettore lo dà; gli avvisi della
  migrazione sono `file_migrated`. Le slide nascoste non si controllano (come la proiezione). Le regole sono
  dati (`LessonRules`): sezioni con fase, minimo, massimo e scheda attesa; mosse con nome, suggerimento e
  registro passivo o attivo; misure per `kind` (slide, minuti, ordine e conteggi delle sezioni; un `kind`
  sconosciuto si misura come `lesson`); limiti di testo, punti chiave, testo di studio (minimo e parole al
  minuto), la serie più lunga di mosse passive; modelli di scheda con le foto minime per valore di un campo;
  competenze delle pause; materie per «Altre materie»; consigli spenti; regole personali. Preset `generic`
  (con «Scheda») e `storia-arte` (con «Scheda» e «Opera»: tre livelli di lettura, tre foto per scultura e
  architettura, campo della data), senza luoghi, libro adottato né materie di un indirizzo.
  `resolveRules(preset, school, teacher)`: la scuola sostituisce ciò che scrive e spegne consigli; il docente
  solo allarga (spegne, alza un tetto, abbassa un minimo, toglie ordine e conteggi delle sezioni), mai più
  severo della scuola, e porta le sue regole personali (solo consigli: luoghi e «prima le opere del
  territorio», lunghezza del testo di studio, «incursioni», pagine obbligatorie). Lo strato della scuola resta
  vuoto finché non c'è LEZ-39.
- **File**: `packages/lesson-deck/src/presets.ts`, `packages/lesson-deck/src/check.ts`,
  `packages/lesson-deck/src/check.test.ts` (nuovi); `packages/lesson-deck/src/index.ts`,
  `packages/lesson-deck/AGENTS.md`, `packages/lesson-deck/package.json` (descrizione);
  `docs/formats/lezioni.md` (sezione «I controlli: consigli, e che cosa serve per pubblicare», con la tabella
  dei codici); `docs/architecture.md`.
- **Test**: 64 in `packages/lesson-deck/src/check.test.ts`: due presentazioni inventate senza alcun rilievo
  (`generic` e `storia-arte`); 33 casi, almeno uno per ogni codice dei preset, con e senza l'errore (un test
  dice se un codice resta senza caso); slide e campo nominati; slide nascoste fuori; lezione rapida con le sue
  misure e senza ordine; `kind` sconosciuto; 40 presentazioni inventate con ogni campo pieno senza eccezioni e
  con codici solo dell'elenco; l'esempio di `docs/formats/lezioni.md` pubblicabile; file rotto, campo sbagliato
  con il posto, avvisi di migrazione; solo i tre controlli fermano la pubblicazione; preset e schede; nessun
  luogo, libro o indirizzo nei preset; preset come dati JSON; gli strati (il docente spegne, non riaccende ciò
  che la scuola ha spento, nessuno spegne ciò che serve per pubblicare, limiti e misure solo più larghi, la
  scuola più severa del preset, sezioni solo della scuola); le cinque regole personali e il loro spegnimento.
  Pacchetto: 138 test.
- **Riga del diario**: `22/11 · LEZ-3: check.ts e presets.ts in packages/lesson-deck: 35 controlli con codici
  stabili, consigli che non bloccano mai, solo base legale e licenza delle immagini e file rotto fermano la
  pubblicazione; preset generic e storia-arte con le schede «Scheda» e «Opera»; resolveRules a tre strati
  (preset, scuola vuota fino a LEZ-39, docente solo più largo con le sue regole personali); 64 test. Aperti:
  LEZ-39 (strato della scuola), LEZ-16 (il profilo del docente di arthistory), lo zod delle regole del docente
  in contracts quando l'API le salva.`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-3.
- **Decisione** (2026-11-22, «Lezioni: i controlli sono consigli, in tre strati»): i controlli di arthistory,
  che lì erano errori fissi nel codice per un docente, nel registro sono dati e consigli con un codice stabile;
  solo la base legale e la licenza delle immagini e un file rotto fermano la pubblicazione agli studenti, e
  nessuno strato li spegne. Gli strati sono preset, scuola (LEZ-39) e docente, come propone LEZ-23 (in attesa
  della scelta dell'umano, il codice segue la proposta: un eventuale strato del dipartimento si aggiunge fra
  scuola e docente con la stessa forma di `SchoolRulesLayer`). Il docente può solo allargare: spegnere un
  consiglio, alzare un tetto, abbassare un minimo, non chiedere più ordine o conteggi delle sezioni; non
  riaccende ciò che la scuola ha spento. Le abitudini del docente di arthistory (prima Firenze, incursioni,
  lunghezza della narrazione, pagine del libro) sono regole personali, solo consigli, invisibili agli altri
  (decisione LEZ-24 del 22/11) e arrivano con l'importazione delle bozze (LEZ-16); i preset escono vuoti di
  luoghi, libri e materie di un indirizzo. Fuori dalla prima versione, perché euristiche sul testo e legate a
  un docente: la «voce da manuale» di arthistory (imperativi, istruzioni d'aula, accenti con l'apostrofo, misure
  in lettere) e lo schema per artista con le opere in ordine di data; restano possibili come codici nuovi.
  La serie delle mosse passive generalizza i «tre espongo di fila» di arthistory a tutte le mosse passive.

## LEZ-14: il controllo da riga di comando e i comandi per gli agenti

- **Che cosa**: `pnpm --filter @registro/lezioni check-deck file.json [altri] [--preset id]` legge uno o più
  file (percorsi dalla cartella in cui è scritto il comando, `INIT_CWD`), stampa per ogni file una riga di
  testa (✓/✗, slide, minuti, errori, avvisi) e i risultati di `checkFile` di LEZ-3 con la **riga del file**:
  ERRORE per `needed_to_publish` e file rotto, AVVISO per i consigli, prima gli errori; esce con 1 solo sugli
  errori (2 se chiamato male, 1 anche per un file che non si apre). La riga di un errore di sintassi viene da
  un lettore JSON proprio (`jsonLines`, che dà anche la riga di ogni chiave per percorso, con i percorsi dei
  messaggi del lettore: `slides[1].images[0].basis`); un campo assente punta alla riga della sua slide. Due
  comandi nuovi per gli agenti: `lezione-scrivi` (dato argomento, materia e anno scrive il file seguendo
  `docs/formats/lezioni.md` e ripete il controllo finché non ci sono ERRORE; niente caricamento, niente
  commit) e `lezione-valida` (corregge solo le righe ERRORE, senza riscrivere né riordinare, senza inventare
  licenze o basi).
- **Scelta fuori scheda**: `apps/lezioni` non esisteva (la crea LEZ-7). La scheda chiede lo script lì, quindi
  `apps/lezioni` nasce ora come pacchetto minimo (`@registro/lezioni`: package.json, tsconfig, vitest,
  AGENTS.md e il link CLAUDE.md) senza Next; LEZ-7 ci aggiunge l'app sul modello di `apps/orario`
  (dipendenze, next.config, le pagine, e2e). La logica sta in `apps/lezioni/src/check-deck.ts` (niente
  `node:`, gira anche nel browser per l'editor, ed è sotto `pnpm layers`); `apps/lezioni/scripts/check-deck.ts`
  legge solo i file. Scrive con
  `process.stdout.write` come gli altri script, senza toccare `biome.json`.
- **File**: `apps/lezioni/` (nuovo: package.json, tsconfig.json, vitest.config.mts, AGENTS.md, CLAUDE.md,
  src/check-deck.ts, src/check-deck.test.ts, scripts/check-deck.ts, scripts/check-deck.test.ts);
  `.opencode/commands/lezione-scrivi.md` e `.opencode/commands/lezione-valida.md` (nuovi);
  `.dependency-cruiser.cjs` (`lezioni` nelle regole `tools-only-through-api` e `tools-stand-apart`, e
  nell'intestazione); `docker/api/Dockerfile` e `docker/web/Dockerfile` (il manifest); `pnpm-lock.yaml`;
  `docs/architecture.md` (tabella dei livelli e «Lezioni»); `AGENTS.md` (mappa e comandi del §8);
  `docs/formats/lezioni.md` (sezione «Il controllo da riga di comando: check-deck»).
- **Test**: 14 in `apps/lezioni`: `jsonLines` (righe di chiavi ed elementi con i percorsi del lettore, riga
  dell'errore di sintassi anche a file troncato, escape, numeri e letterali); `checkDeckText` (file giusto
  esce con 0 e gli avvisi non contano; JSON rotto esce con 1 e dice la riga; campo del tipo sbagliato con la
  sua riga; immagine senza base è ERRORE con la riga del campo; campo assente punta alla slide; errori prima
  degli avvisi e `--preset`; formato più nuovo); il comando vero lanciato con `node --import tsx` (giusto → 0,
  con un errore di formato → 1 e «riga 4», file mancante, uso senza file → 2, `--preset`).
- **Riga del diario**: `22/11 · LEZ-14: apps/lezioni nasce con il solo check-deck (pnpm --filter
  @registro/lezioni check-deck file.json): ERRORE e AVVISO di checkDeck con la riga del file, esce con 1 solo
  sugli errori; comandi lezione-scrivi e lezione-valida in .opencode/commands; 14 test. Aperti: LEZ-7 (l'app
  in apps/lezioni), LEZ-15 (le bozze di arthistory, che check-deck non legge).`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-14.
- **Decisione** (2026-11-22, «Lezioni: check-deck, il cancello degli agenti»): il controllo deterministico
  dei file è `check-deck` in `apps/lezioni`, sopra `checkFile` del pacchetto puro: ERRORE solo per ciò che
  ferma la pubblicazione (file rotto, base legale e licenza delle immagini), AVVISO per i consigli, uscita 1
  solo sugli ERRORE, così un modello debole scrive una lezione meno brillante ma non formalmente sbagliata e
  non è spinto a riscrivere per togliere un consiglio. Ogni riga porta la riga del file, perché un modello
  piccolo corregge meglio un punto preciso. Gli agenti non caricano e non fanno commit: il file lo carica il
  docente (unione per `deckId` e `basedOn`). `apps/lezioni` nasce prima di LEZ-7 come pacchetto minimo, per
  tenere lo script dove la scheda lo vuole.

## Review avversaria di LEZ-1, LEZ-2, LEZ-3, LEZ-4, LEZ-5, LEZ-14 (22/11)

Ho riletto ogni punto di «Fatto quando» sul codice e sui test. Sono fatti tutti, tranne il test dell'API
«node:crypto = WebCrypto» di LEZ-4 punto 1, che va con LEZ-6 perché l'API dell'impronta non esiste ancora. Ho
controllato anche le regole d'oro: niente tabelle né RLS (non ci sono dati di scuola), nessun prefisso di id,
enumerati `as const` aperti, nessuna scelta di scuola nei preset (niente Firenze, libro adottato o materie),
note mai nella proiezione (zod `strict()`). Ho provato `lesson-deck-is-pure` con un import `node:fs` messo
apposta: `pnpm layers` lo ferma.

**Corretti** (ognuno con un test che fallisce senza la correzione):

- `c4db63bb` **LEZ-5**: `reducePresenter`. Una modifica dal vivo *prima* della slide in corso (una slide
  aggiunta o nascosta) cambiava l'indice e azzerava zoom e carte scoperte della stessa slide. Ora la stessa
  slide spostata tiene zoom e gioco. Lo zoom torna a 0 solo se supera le immagini rimaste. Test: «an edit
  before its slide keeps the zoom and the cards turned».
- `4844fb19` **LEZ-14**: `check-deck --preset storia_arte` (un errore di battitura) controllava in silenzio
  con `generic` e usciva con 0. Ora esce con 2 e dice i preset che conosce. Anche l'uso li elenca da
  `PRESETS`. Test in `apps/lezioni/scripts/check-deck.test.ts`.
- `93ddbf8d` **LEZ-1** punto 4: l'esempio di `docs/formats/lezioni.md` e `sampleDeck()` avevano
  un'immagine `licence: own` con `pickedBy: teacher`. La scheda chiede «nessuna immagine o solo in pubblico
  dominio», e `lezione-scrivi` usa l'esempio come modello di forma ma vieta `pickedBy: teacher`. Ora
  l'immagine è `public_domain` con `basis: licence`, `origin: web`, autore inventato e `pickedBy: null`.

**Lasciati aperti** (non sono difetti di queste schede, ma vanno detti):

- **Campi della scheda non proiettati.** `projectSlide` manda al muro tutti i campi della scheda, anche
  quelli che il modello segna `projected: false` (solo Regia e dispensa). Non sono note, ma il muro non
  dovrebbe disegnarli. Serve che LEZ-8/LEZ-10 li tolgano con il modello, oppure un parametro `templates`
  facoltativo di `projectDeck` per `wall`. La scelta è dell'umano o di LEZ-10.
- **La pausa sul muro porta la risposta.** La pausa proiettata ha `answer` e `correct`. arthistory fa lo
  stesso: la risposta si accende alla seconda pressione. La proiezione (LEZ-10) deve mostrarla solo quando la
  Regia la svela, e LEZ-5 non ha ancora uno stato «risposta svelata» della pausa. Va aggiunto con la
  proiezione delle pause.
- **Didascalia rinviata e testo alternativo.** Con `deferCaption` l'immagine arriva al muro senza
  didascalia, che è anche il suo testo alternativo. La proiezione deve dare un nome neutro («Immagine 1»)
  per WCAG 1.1.1.
- **Minore.** `card_photos_few` legge `photos.byValue[value]` senza `Object.hasOwn`: un valore come
  «constructor» leggerebbe il prototipo. Non dà un avviso sbagliato, perché il confronto è falso, ma è da
  pulire.
- **Per LEZ-10.** arthistory usa 18 px per l'etichetta della pausa con la risposta accesa. Nel registro
  il minimo è 22 px.

**Controlli**: `TURBO_FORCE=true pnpm check` con exit 0 prima dei commit, e il pre-commit li ha
rilanciati su ognuno. Test: lesson-deck 139 (prima 138), lezioni 15 (prima 14). Nessun e2e toccato:
queste schede non hanno schermate.

**Riga del diario in più**: `22/11 · Review LEZ-1…5, LEZ-14: tre correzioni (la Regia tiene zoom e carte
se si modifica prima della slide; check-deck rifiuta un preset sconosciuto; l'esempio del formato usa
un'immagine in pubblico dominio); aperti: campi della scheda non proiettati, risposta della pausa da svelare,
testo alternativo con didascalia rinviata (LEZ-10).`

## LEZ-8: la tela della proiezione, adattamento e temi (23/11)

- **Che cosa**: `apps/lezioni` diventa un sito statico Next (`output: 'export'`, `lang="it"`) sul modello di
  `apps/orario`, con i fogli di `packages/ui` e la cornice di `packages/tool-kit` (`ToolFrame`, `HelpPage`,
  `PrivacyPage`). Pagine: `/` (anteprima della tela: la presentazione inventata `demoDeck` slide per slide, nei
  tre temi, la pausa anche come domanda e come risposta svelata), `/proiezione/?c=<canale>`, `/aiuto/` (con la
  tabella dei tasti), `/privacy/`.
  1. **Tela fissa** 1280×720 (`apps/lezioni/src/canvas/canvas.ts`) scalata con una sola trasformazione (`ScaledCanvas`); la
     miniatura (`SlideThumbnail`) è la stessa `ProjectedSlideView`: stesso markup, stesse misure.
  2. **Adattamento** `fitText`: rimpicciolisce a passi fino al punto in cui ogni testo è al minimo (corpo 22,
     titolo 34 come valori iniziali, `DEFAULT_MINIMUMS`, passabili), mai sotto (CSS `max(22px, …)`, e la tela ha
     22 px di base); se non entra la slide è «troppo lunga» (`data-overflow`, e nella miniatura la scritta
     «Troppo lunga: anche al carattere minimo non entra…»). Con il corpo ingrandito (`scale` > 1) non
     rimpicciolisce: la slide scorre, e il testo che scorre è una regione raggiungibile da tastiera.
  3. Disposizione con immagine (immagine a sinistra, dettagli piccoli sotto, testo a destra) e senza (testo su
     tutta la tela, corpi più grandi); nessun credito sotto le foto; testo alternativo mai vuoto.
  4. **Temi** Lavagna, Chiara, Alto contrasto come dati (`apps/lezioni/src/canvas/themes.ts`), misurati da
     `themes.test.ts` (testo ≥ 4,5:1, segni e controlli ≥ 3:1); l'arancio sulla lavagna è solo `mark` (barre e
     bordi), e un test controlla che `wall.css` non lo usi mai come `color`. Nessuna animazione (i comandi del
     muro appaiono e spariscono senza dissolvenza), `prefers-reduced-motion` rispettato.
  5. **Proiezione** (`apps/lezioni/src/components/projector.tsx`): «chiedo» all'apertura, battito, «In attesa della Regia» e
     «La Regia è chiusa», F per lo schermo intero, i comandi sul muro e i tasti che chiedono alla Regia
     (`FromProjector`) senza cambiare la vista. Riceve dal canale solo la proiezione per il muro, riletta con lo
     zod stretto, e lo stato.
- **I due punti lasciati dalla review**:
  - *Campi della scheda non proiettati*: `projectSlide`/`projectDeck` hanno un terzo argomento facoltativo
    `{ templates }`; per `wall` con i modelli restano solo i campi `projected`, nell'ordine del modello, e
    niente di una scheda con un modello sconosciuto; senza modelli e per studenti e famiglie non cambia niente.
    Lo strumento passa i modelli delle regole della presentazione (`wallDeck` in `apps/lezioni/src/canvas/wall.ts`).
  - *La risposta della pausa*: `PresenterState` ha `pause` fra `off`, `question`, `answer` («risposta
    svelata», `PAUSE_PHASES`); il comando della Regia `{ type: 'pause', phase? }` (senza fase: slide → domanda
    → risposta → slide) vale solo su una slide con la pausa; ogni cambio di slide torna a `off`, una modifica
    prima della slide lo tiene, una pausa tolta lo spegne. Il muro **non** può chiederlo (nessun messaggio
    `FromProjector`). `parseFromRegia` legge uno stato senza `pause` (una Regia di prima) o con una fase
    sconosciuta come `off`: la risposta non esce mai per sbaglio. Il muro disegna la risposta solo con
    `answer`: prima non è nella pagina; l'opzione giusta dice «giusta» in parole, non solo col bordo.
- **Accessibilità**: i tasti stanno sull'elemento della proiezione (`<main tabIndex=-1>`, prende il fuoco
  all'apertura e a ogni clic): senza il fuoco, in un campo o nel dialogo non agiscono. `WALL_KEYS`
  (`apps/lezioni/src/canvas/keys.ts`) è la tabella unica, mostrata dal dialogo `?` («Tasti della proiezione») e da `/aiuto/`;
  dal dialogo si spengono quelli di un carattere (Spazio, F, I, +, −, ?), salvato nel browser (2.1.4); frecce e
  pagina su/giù restano. `aria-live` annuncia slide, domanda e risposta svelata.
- **Scelte fuori scheda**: `kind: 'lessons'` nel `ToolDefinition` senza permessi (`scopes: []`): non è fra i
  `TOOL_KINDS` del registro e non lo aggiungo (lo decide LEZ-7 con il cassetto). Le immagini `embedded` ammettono
  anche `data:image/svg+xml` (in un `<img>` non esegue niente), per i disegni inventati della presentazione
  d'esempio senza rete. Porta di sviluppo 3014, e2e da solo 3240 (`E2E_ALONE_PORT`). Corretto un errore della
  bozza: il pavimento dell'adattamento era il primo testo che tocca il minimo (con l'etichetta già a 22 non si
  rimpiccioliva niente), ora è l'ultimo.
- **File**: `packages/lesson-deck/src/presenter.ts`, `presenter.test.ts`, `project.ts`, `project.test.ts`,
  `AGENTS.md`; `apps/lezioni/` (package.json, tsconfig, vitest, next.config.ts, playwright.alone.config.ts,
  .env.example, public/icon.svg, AGENTS.md, src/tool.ts, src/demo.ts, src/canvas/*, src/components/*,
  src/app/*, e2e/projection.alone.ts); `pnpm-lock.yaml`; `docs/architecture.md`; `docs/formats/lezioni.md`
  (la riga della scheda nella tabella della proiezione, il paragrafo della pausa); `AGENTS.md` (mappa).
- **Test**: lesson-deck 141 (prima 139: la pausa in tre fasi, la lettura dello stato vecchio, i campi della
  scheda sul muro); lezioni 43 unitari (prima 15; tela e minimi, pavimento, sforamento, scorrimento; contrasto dei tre
  temi e l'arancio mai testo; tasti, spegnimento, tasti di un campo; muro senza note né campi non proiettati,
  canale stretto; slide resa in markup: con e senza immagine, minimi, pausa e risposta, zoom, miniatura =
  muro con `scale(0.25)`); 5 e2e da solo (`pnpm --filter @registro/lezioni e2e:alone`) con axe WCAG 2.1 AA
  nei tre temi: anteprima e «Troppo lunga», attesa e richieste senza decidere, misure della miniatura uguali al
  muro, tasti solo col fuoco e spegnibili (la scelta resta), pausa e risposta, sforamento a 22 px, scorrimento
  da tastiera, nero, Regia chiusa.
- **Riga del diario**: `23/11 · LEZ-8: apps/lezioni sito statico (anteprima, /proiezione/, aiuto, privacy):
  tela 1280×720 scalata, adattamento mai sotto 22/34 con «troppo lunga», temi Lavagna, Chiara, Alto contrasto
  con test del contrasto, tasti solo col fuoco e spegnibili (2.1.4); projectDeck con templates per il muro,
  stato pause off/question/answer nella Regia; 30 test + 5 e2e con axe. Aperti: LEZ-9 (la Regia che manda deck
  e stato), LEZ-10 (i tasti della Regia, P per la pausa), LEZ-7 (cassetto).`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-8.
- **Decisione** (2026-11-23, «Lezioni: la tela e la pausa sul muro»): una sola tela di 1280×720 per muro,
  Regia ed editor, scalata con una trasformazione; i minimi sono di tela e valori iniziali (22 e 34), passati
  come parametro perché li possa scegliere la scuola; sotto il minimo non si scende mai, si avvisa. Il muro
  riceve la proiezione con i soli campi proiettati delle schede. La pausa ha tre fasi nello stato della Regia
  e il muro non può svelarla; un tasto P della Regia (LEZ-10) la farà girare.

## LEZ-9 e LEZ-10: la Regia, il gobbo e i suoi comandi (23/11)

- **Che cosa**: la pagina `/regia/` di `apps/lezioni` (`?c=<canale>` per nominare il canale, altrimenti uno
  suo a caso), aperta con la lezione inventata `demoDeck` o con «Apri un file…» (un file `.json` di «Lezioni»
  letto con `fromFile`), finché il cassetto (LEZ-7) non dà quella del docente. Dall'anteprima `/` c'è il
  bottone «Apri la Regia con questa lezione».
- **LEZ-9** (`apps/lezioni/src/regia/gobbo.ts`, `apps/lezioni/src/components/gobbo.tsx`, `apps/lezioni/src/components/regia.tsx`):
  1. Colonna sinistra «Sul muro adesso» (la `SlideThumbnail` vera, larga quanto la colonna; un clic
     sull'immagine fa lo zoom sul muro; «Schermo nero» scritto sopra quando c'è) e «Poi» con miniatura, mossa e
     minuti; sull'ultima slide «Ultima slide: chiudi richiamando il filo rosso.», il filo rosso e «Prima di
     congedarli:» con i compiti.
  2. Colonna destra «Gobbo · solo per te»: `gobboPanels` dà i riquadri in `GOBBO_ORDER` (mossa e
     suggerimento, Testo/Parlato, testo di studio, In aula, Il guizzo, Sul libro, Altre materie, «Lettura della
     scheda: <modello>» con i livelli di lettura e poi gli altri campi non proiettati, Date, Approfondimenti, Da
     far esplorare, Collegamenti, «Pausa N · a scelta · <competenza>» con l'opzione giusta scritta «giusta» e la
     risposta, Se te lo chiedono), solo quelli pieni. Le risorse si aprono in una nuova finestra, detto anche a
     voce; solo indirizzi `http(s)` (`safeHref`: un `javascript:` di un file resta testo).
  3. Markdown leggero (`apps/lezioni/src/regia/markdown.ts`: grassetto, corsivo, elenchi, paragrafo-nota) reso come testo, mai
     HTML. Regia a 18 px di base, testo di studio a 22 px.
- **LEZ-10** (`apps/lezioni/src/regia/clock.ts`, `apps/lezioni/src/regia/keys.ts`, `apps/lezioni/src/regia/room.ts`, `apps/lezioni/src/regia/open-projection.ts`):
  1. Tempo della slide `mm:ss / N′` (riparte a ogni visita della slide) e della lezione (scritto «parte alla
     prima azione» finché non si fa la prima: un tasto, un clic, «Apri proiezione», una richiesta del muro),
     con «+2′ oltre» scritto; `aria-live` dice «Tempo della slide finito: previsti 3′.» una volta per visita.
  2. Nero (B, `aria-pressed`), Solo slide (S: la Regia diventa la tela pulita con Indietro, Avanti, «Torna alla
     Regia (S)»; Esc chiude prima lo zoom, poi Solo slide), A−/A+ salvato per l'aula scritta nel campo «Aula»
     (`localStorage`, una chiave per aula), zoom «Zoom (I): la slide intera / l'immagine / il dettaglio N» con la
     didascalia da museo della tela, la striscia delle slide (`aria-current="step"`, riempita e in grassetto; la
     mossa attiva con ▴ e «mossa attiva» nel nome).
  3. `REGIA_KEYS` è la tabella unica (dialogo «Tasti della Regia» e `/aiuto/`); i tasti agiscono solo sul
     `<main>` della Regia, mai in un campo o in un dialogo (`keyBelongsToTarget` della proiezione); con il fuoco
     sulle note del gobbo ↑ ↓ le scorrono, ← → cambiano sempre slide. Spegnibili quelli di un carattere, la
     stessa scelta della proiezione (`estia-lezioni:tasti-singoli`).
  4. Ogni comando ha un nome scritto; `aria-live` dice «Slide 2 di 4: titolo» (con nero, domanda, risposta
     svelata); il fuoco torna sulla Regia quando il controllo che lo aveva sparisce (zoom, Solo slide) e i
     dialoghi lo rendono a chi li ha aperti.
  5. «Apri proiezione (P)» apre `/proiezione/?c=<canale>` 1280×720; con la Window Management API
     (`getScreenDetails`) va sull'altro schermo; se è già aperta la porta avanti («Porta avanti la proiezione»).
     «Proiettore collegato / spento» dal battito, scritto e con un pallino pieno o vuoto.
- **Scelte da far vedere all'umano**:
  - **P apre la proiezione, D gira la pausa.** La scheda LEZ-10 elenca i tasti di arthistory (P = proiezione);
    la nota di LEZ-8 diceva «un tasto P della Regia farà girare la pausa». Ho tenuto P come in arthistory
    (l'abitudine del docente) e messo la pausa su D («domanda»). Va corretta la frase della decisione LEZ-8
    proposta più sopra: «un tasto D della Regia la fa girare».
  - Un commit per scheda, ma la Regia sta tutta nel secondo: il primo (LEZ-9) porta le regole del gobbo, il
    Markdown leggero e i riquadri disegnati, con i loro test; il secondo (LEZ-10) la pagina che li usa con i comandi.
  - Il tema del muro si sceglie nella Regia (salvato nel browser) e va alla proiezione con la presentazione.
  - `expectAccessible` è ora in `apps/lezioni/e2e/a11y.ts`, copia di quella del registro (uno strumento non importa
    `apps/web`), usata dai due e2e.
- **Aperti**: l'e2e «con la sessione» del registro aspetta LEZ-7 (oggi la Regia non parla col registro); il
  «racconto» a voce di arthistory e i giochi (parcheggiati) non ci sono; G (gira tutte le carte) arriverà con i
  giochi. La Regia non salva niente: apre un file, non lo scrive (l'editor è LEZ-11).
- **Test**: lezioni da 43 a 73 unitari (gobbo: ordine, nomi, ogni riquadro solo col suo campo, Testo/Parlato,
  lettura della scheda, numeri delle pause, `safeHref`; Markdown leggero; tempi e avviso una volta; tasti e
  spegnimento; aula; finestra della proiezione; riquadri resi in markup) e 5 e2e nuovi
  (`apps/lezioni/e2e/regia.alone.ts`, con axe WCAG 2.1 AA): gobbo in ordine e Testo/Parlato con V, zoom col clic
  sulla miniatura e fuoco che torna, ultima slide; proiezione guidata, le sue richieste applicate, D e B, la
  Regia chiusa; tasti mai nel campo «Aula» né senza fuoco, dialogo `?`, tasti singoli spenti; tempi con
  `page.clock` («parte alla prima azione», «+2′ oltre», avviso una volta); Solo slide, A+ per aula dopo il
  ricarico, «Apri proiezione» in una finestra nuova.
- **Riga del diario**: `23/11 · LEZ-9, LEZ-10: la Regia di «Lezioni» (/regia/): Sul muro adesso, Poi, il gobbo
  nell'ordine di arthistory col Markdown leggero, tempi con «+2′ oltre» scritto e detto una volta, Nero, Solo
  slide, A−/A+ per aula, zoom, striscia, tasti solo col fuoco e spegnibili (P proiezione, D pausa), Apri
  proiezione con la Window Management API come miglioria; 30 test + 5 e2e con axe. Aperti: e2e con la
  sessione (LEZ-7), racconto e giochi.`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-9, LEZ-10.
- **Decisione** (2026-11-23, «Lezioni: i tasti della Regia»): i tasti della Regia sono quelli di arthistory (P
  apre la proiezione, S Solo slide, V Testo/Parlato, I zoom, B nero), più D per la pausa e ? per l'elenco; agiscono
  solo col fuoco sulla Regia e quelli di un carattere si spengono (2.1.4). A−/A+ è dell'aula, non della slide:
  salvato nel browser per il nome dell'aula.

## LEZ-11: l'editor «Scrivi», una slide per volta (23/11)

- **Che cosa**: la pagina `/scrivi/` di `apps/lezioni` dentro `ToolWorkspace` (copia nel browser a ogni
  modifica, «Salva su file», Google Drive se c'è il client id). Il lavoro è la presentazione stessa nella busta
  degli strumenti (`lessonFile`: `estia-tool`, strumento `lessons`, versione 1; dentro, il file v1 letto con
  `fromFile`). «Apri un file di lezione…» legge la busta o la presentazione da sola (un agente, arthistory) con
  `readLessonText`, e ora anche la Regia apre così (prima apriva solo la presentazione da sola, quindi non un
  file salvato dall'editor). «Prova in Regia» apre in un'altra scheda `/regia/?d=scrivi`, che parte dalla copia
  del browser. L'anteprima `/` ha «Scrivi una lezione».
- **Fatto quando** (`docs/tasks/LEZ-11.md`):
  1. Intestazione: titolo, tipo (`lesson`, `rapid`), materia, anno di corso, filo rosso, sommario, compiti,
     preset (`apps/lezioni/src/components/editor/deck-header.tsx`).
  2. Slide: «Nuova slide dopo questa» (nella sezione della precedente), Duplica (id nuovo, mai nascosta),
     Sposta su/giù, Alt+↑/↓ sulla slide dell'elenco (il fuoco la segue), trascinamento, Nascondi
     (`aria-pressed`, «nascosta» scritto nell'elenco, fuori da minuti e ritmo), Ritira con «Rimettila» che la
     riporta al suo posto (id nuovo se intanto è stato preso). Il modulo della slide ha sezione, mossa (con il
     suggerimento e «la classe lavora/ascolta»), minuti, titolo, testo (caratteri sul limite), punti chiave,
     didascalia rinviata e i campi del modello di scheda (corto, lungo, data, scelta; «sul muro» o «solo Regia e
     dispensa» scritto). Le funzioni sono pure in `apps/lezioni/src/editor/edit.ts`.
  3. Note: testo di studio con Markdown leggero e l'anteprima accanto (la stessa `LightMarkdown` della Regia),
     In aula, Parlato, Sul libro, Date, Approfondimenti, Collegamenti, Se te lo chiedono (i nomi del gobbo);
     Il guizzo, Altre materie, Da far esplorare (risorse); la pausa chiusa (A B C con la giusta) o aperta,
     risposta e competenza (scelta fra quelle del preset, se ne ha).
  4. Immagine (`apps/lezioni/src/components/editor/image-form.tsx`): indirizzo web, nome su Commons o file del computer (dentro
     la lezione come data URL, `embedded`; avviso sopra 1,5 MB), didascalia obbligatoria («il soggetto: è anche
     il testo alternativo»), licenza, base, origine, autore, attribuzione, fonte; Prima/Dopo/Togli tengono i
     giochi sulla stessa immagine. Un'immagine nuova o di cui il docente cambia il file è `pickedBy: 'teacher'`.
     Senza licenza o base scrive «Serve per pubblicare: licenza e base legale» e si salva lo stesso.
  5. «Da sistemare» (`apps/lezioni/src/editor/to-fix.ts`): i risultati di `checkDeck`, prima quelli che servono per pubblicare,
     ognuno con «Serve per pubblicare» o «Consiglio» scritto; il conteggio è un `role=status`; ogni voce è un
     bottone che porta il fuoco al campo (`fieldId`/`fieldCandidates` di `apps/lezioni/src/editor/fields.ts`: lo stesso id
     per il controllo e per il `field` del controllo, poi chi lo contiene, poi il titolo). La barra del tempo
     (`timeBar`: «38 minuti su 30–55: nei tempi.», «mancano», «oltre») e la striscia del ritmo (`rhythmStrip`:
     una cella per slide mostrata, larga quanto i minuti, ▴ se la classe lavora, «!» e una frase sulle mosse
     passive di troppo; un clic sceglie la slide).
  6. Nessuna modifica persa: la copia nel browser a ogni modifica, il file e Drive del `SavePanel`. **La
     versione nel cassetto (LEZ-7) non c'è ancora**: la riga «il salvataggio fa una versione» resta aperta.
- **Scelte da far vedere all'umano**:
  - **La pagina è `/scrivi/`, non la home**: la home resta l'anteprima della tela, con il link a «Scrivi»
    (a differenza di `apps/orario`, dove la home è il lavoro). Si può invertire quando arriva l'elenco (TOOL-49).
  - **Due «Apri»**: quello del pannello Salvataggio apre solo i file dello strumento (busta); «Apri un file di
    lezione…» apre anche il file da solo. Unirli vorrebbe un `parse` della busta più largo in `packages/tool-kit`.
  - **Controlli nativi** (`input`, `select`, `textarea` nel `.field` di `packages/ui`) e non i `SelectField` di
    React Aria: «Da sistemare» deve dare il fuoco a un id preciso; dai `packages/ui` vengono `Block`, `Meter`, i
    toast e lo stile dei campi.
  - I toast stanno solo nella pagina Scrivi (`ToastProvider` lì, non nel layout): sul muro un `role=status`
    in più rompeva gli e2e della proiezione e non serve.
  - Ritira toglie la slide dalla presentazione (con «Rimettila» finché la pagina è aperta): la storia delle
    versioni del cassetto (LEZ-7) terrà le vecchie.
- **Aperti**: la versione nel cassetto e l'e2e con la sessione (LEZ-7); i giochi nell'editor (parcheggiati: un
  gioco letto da un file resta nel file e i controlli lo indicano); Commons senza ricerca (si scrive il nome del
  file); stampa e crediti (altre schede).
- **Test**: lezioni da 73 a 98 unitari: `apps/lezioni/src/editor/edit.test.ts` (nuova dopo la corrente, duplica, sposta, ritira e
  rimetti, immagini con `pickedBy` e giochi che seguono), `apps/lezioni/src/editor/editor.test.ts` (id dei campi, busta e file da solo,
  barra del tempo, striscia del ritmo, «Da sistemare» con «Serve per pubblicare» prima e il salvataggio che
  non guarda i controlli), `apps/lezioni/src/components/editor/slide-form.test.tsx` (ogni controllo che `checkDeck` nomina su tre
  lezioni, una fatta apposta per romperne undici, ha il suo campo nel modulo e non solo il titolo; «Serve per
  pubblicare» scritto; un valore sconosciuto tenuto). E2e nuovo `apps/lezioni/e2e/scrivi.alone.ts` (con axe WCAG 2.1 AA in
  tre momenti): una lezione da zero con intestazione e tre slide, anteprima del Markdown, Alt+↑ col fuoco che
  resta e l'annuncio, trascinamento, Nascondi, Ritira e Rimettila, «Da sistemare» che porta al campo, immagine
  dal computer senza licenza che segna «Serve per pubblicare» due volte e porta alla licenza, ricarico con la
  copia del browser, file salvato (busta, immagine `unknown`/`none`/`teacher`, slide nascosta), «Prova in
  Regia». I tre e2e di prima passano. `TURBO_FORCE=true pnpm check` verde.
- **File**: `apps/lezioni/src/editor/` (`edit.ts`, `fields.ts`, `lesson-file.ts`, `rhythm.ts`, `to-fix.ts` e i test),
  `apps/lezioni/src/components/editor/` (`scrivi.tsx`, `deck-header.tsx`, `slide-form.tsx`, `image-form.tsx`,
  `time-rhythm.tsx`, `to-fix-panel.tsx`, `inputs.tsx`), `apps/lezioni/src/app/scrivi/page.tsx`, `apps/lezioni/src/app/scrivi.css`,
  `apps/lezioni/src/app/regia/regia-page.tsx` (`?d=scrivi`), `apps/lezioni/src/components/regia.tsx` (`initialDeck`,
  `readLessonText`), aiuto («Scrivi» e i suoi tasti), anteprima, `apps/lezioni/AGENTS.md`, `docs/architecture.md`,
  `docs/formats/lezioni.md` (la busta).
- **Riga del diario**: `23/11 · LEZ-11: l'editor «Scrivi» di «Lezioni» (/scrivi/): intestazione, slide nuove,
  duplicate, spostate coi tasti e trascinando, nascoste, ritirate e rimesse; modulo con scheda, immagini (licenza,
  base, fonte, pickedBy teacher), note col Markdown e l'anteprima, risorse, pausa; Da sistemare che porta al campo
  («Serve per pubblicare» a parole), barra del tempo e striscia del ritmo; copia nel browser, file e Drive nella
  busta lessons; Prova in Regia; 25 test + 1 e2e con axe. Aperti: versione nel cassetto (LEZ-7).`
- **Righe di `docs/gaps.md`**: LEZ-11 da chiudere tranne il punto 6 per la versione (va con LEZ-7): segnarla
  «fatta, la versione con LEZ-7».
- **Decisione** (2026-11-23, «Lezioni: il file dell'editor»): l'editor salva la presentazione nella busta degli
  strumenti (`estia-tool`, strumento `lessons`) come gli altri strumenti, e chi legge (editor, Regia) accetta
  anche la presentazione da sola, che resta il formato per gli agenti e per arthistory. Ogni campo
  dell'editor ha per id il percorso del file che `checkDeck` scrive in `field`: un controllo nuovo prende il suo
  id da `fieldId`, così ogni voce di «Da sistemare» porta al suo campo (un test lo controlla).

## LEZ-13: «Stampa», dispensa, scaletta e foglio delle risposte (23/11)

- **Che cosa**: la pagina `/stampa/` di `apps/lezioni` con tre fogli, scelti nell'indirizzo come in arthistory
  (`?v=dispensa|scaletta|foglio`, `?s=0&s=3`, `?d=scrivi` per la lezione di Scrivi in questo browser; senza
  `d` la lezione inventata, e se Scrivi non ha una lezione lo dice). Il PDF lo fa il browser («Salva come
  PDF»); in stampa restano solo i fogli (`no-print`, `@media print` in `apps/lezioni/src/app/print.css`, A4,
  corpo mai sotto 11pt, crediti a pagina nuova). Link «Stampa» da Scrivi e dall'anteprima; la sezione
  «Stampa» nell'aiuto. Le regole sono nel pacchetto puro: `packages/lesson-deck/src/print.ts` (`handout`,
  `handoutCard`, `handoutPicks`, `handoutQuery`, `outline`, `answerSheet`, `pauseNumbers`, `shownSlides`).
- **Fatto quando** (`docs/tasks/LEZ-13.md`):
  1. Dispensa: titolo, scheda intera (anche i campi che il muro non mostra, nell'ordine del modello), immagini
     per gli studenti (`projectSlide(…, 'students')`: senza licenza o base non si stampano e la pagina lo dice a
     schermo) e testo di studio in Markdown leggero delle slide scelte; crediti in fondo (ogni immagine una
     volta, con le slide in cui compare, autore, licenza, attribuzione, fonte). Mai regia, parlato, domande
     previste, date, approfondimenti, collegamenti né pagine del libro, mai le slide nascoste.
  2. Scaletta: numero, titolo, sezione e mossa (con i nomi del preset), minuti, e il totale (con quante slide
     non hanno minuti).
  3. Foglio delle risposte: nome, classe e data da scrivere; per ogni pausa «Pausa n» con A, B, C da barrare
     (tante lettere quante opzioni) o tre righe per una pausa aperta (o di un tipo sconosciuto); mai le
     domande. La numerazione è `pauseNumbers` del pacchetto, che ora usa anche la Regia (spostata da
     `apps/lezioni/src/regia/gobbo.ts`).
- **Scelte da far vedere all'umano**:
  - **Le slide dell'indirizzo si contano fra quelle mostrate** (`?s=0` è la prima slide che la Regia
    proietta), non fra tutte come in arthistory: le nascoste non vanno agli studenti, e così i numeri sono gli
    stessi della Regia e della scaletta. Un indice fuori misura si ignora; nessuna casella spuntata = tutte.
  - **La dispensa porta la scheda intera** (in arthistory c'erano autore, data, tecnica…): il modello la
    descrive già come «solo Regia e dispensa» per i campi non proiettati.
  - **La scelta delle slide resta nell'indirizzo anche passando a Scaletta e Foglio**, così tornando alla
    dispensa non si perde.
  - Niente copertina con logo e firma, niente impaginazioni «affiancata» e «rivista» di arthistory: il logo e
    il nome sono della scuola e del docente (parametri, non codice); possono diventare una scheda.
  - `editorDeck` è uscito da `regia-page.tsx` in `apps/lezioni/src/editor/browser-deck.ts`, usato da Regia e Stampa.
- **Test**: lesson-deck da 140 a 152 (`packages/lesson-deck/src/print.test.ts`: 40 lezioni inventate con
  segni in ogni nota privata e nelle pagine, mai nella dispensa; slide scelte contate fra le mostrate; lettura
  dell'indirizzo; crediti una volta per immagine; scheda nell'ordine del modello; scaletta con il totale;
  foglio con i numeri della Regia su 40 lezioni); lezioni da 98 a 105 (`apps/lezioni/src/components/print/sheets.test.tsx`:
  la dispensa disegnata non contiene nessun testo privato della lezione inventata; i numeri del foglio sono i
  titoli «Pausa n» del gobbo; l'indirizzo). E2e nuovo `apps/lezioni/e2e/stampa.alone.ts` (axe WCAG 2.1 AA su
  ogni foglio): dispensa senza note, scelta delle slide con l'indirizzo, crediti, stampa emulata senza
  comandi, scaletta col totale, foglio senza domande e «Pausa 1» anche nella Regia, Scrivi vuoto. I 15 e2e da
  soli passano (porta 3600). `TURBO_FORCE=true pnpm check` verde.
- **Riga del diario**: `23/11 · LEZ-13: «Stampa» in apps/lezioni (/stampa/: dispensa con scheda, immagini per
  gli studenti e crediti, mai le note; scaletta col totale; foglio delle risposte senza domande), scelta e
  numeri in packages/lesson-deck/src/print.ts (pauseNumbers ora anche della Regia); 19 test unitari nuovi,
  e2e stampa.alone con axe. Aperti: copertina e impaginazioni di arthistory, crediti dentro il registro (LEZ-12).`
- **Righe di `docs/gaps.md` da chiudere**: LEZ-13.
- **Decisione** (da `docs/decisions.md`, 2026-11-23, «Lezioni: la stampa»): dispensa, scaletta e foglio sono
  una funzione pura del pacchetto e una pagina dello strumento, con tutto nell'indirizzo; le slide si contano
  fra quelle mostrate, come la Regia; la dispensa è la proiezione per gli studenti più il testo di studio,
  quindi mai note private né pagine e mai un'immagine senza licenza o base; il foglio delle risposte ha solo i
  numeri della Regia, le domande stanno sulla lavagna (telefoni vietati in classe).

## Review avversaria di LEZ-8, LEZ-9, LEZ-10, LEZ-11, LEZ-13 (23/11)

Ho provato a rompere la proiezione, la Regia, l'editor e la stampa sul sito statico (porte 3601 e 3602), con
sonde Playwright buttate dopo l'uso e con i test che restano. Nessun database, nessuna migrazione; arthistory
non letto né eseguito; il checkout principale non toccato.

**Tenuto** (provato, nessun difetto):

- **Note mai sul muro.** Un terzo ascoltatore sul `BroadcastChannel` ha registrato ogni messaggio di una lezione
  intera (avanti su ogni slide, pausa, risposta, zoom, due finestre di proiezione, proiezione ricaricata): solo
  `deck`, `state`, `ask`, `present`, e in nessun messaggio né nel DOM del muro c'è un testo di studio, una nota
  privata, le pagine o le chiavi `study`/`private`/`pages`. `wallDeck` su 300 presentazioni inventate passa lo
  zod stretto e si rilegge uguale (nessun muro vuoto per un mazzo rifiutato).
- **La risposta della pausa** è disegnata solo con `pause === 'answer'`: prima non c'è nel DOM (né «giusta» né
  la risposta). La pausa proiettata porta ancora `answer` e `correct` nel messaggio, come in arthistory: chi
  apre gli strumenti del browser sul muro la legge. Da decidere se toglierla dal messaggio fino allo svelamento
  (servirebbe un `ProjectedDeck` diverso per fase).
- **Corpo mai sotto 22 (titolo 34)** a ogni A−/A+ e adattamento: ogni testo della tela ha `max(minimo, …)` e il
  CSS della tela parte da 22 px; la didascalia dello zoom e il segnaposto dell'immagine anche.
- **Tasti e fuoco**: 2.1.4 (spegnibili) e solo col fuoco, già coperti; il dialogo dei tasti e «Solo slide»
  passano axe in chiaro e scuro a 320, 640 e 1280 px e il fuoco torna su `main`.

**Corretti** (ognuno con un test che fallisce senza la correzione):

- `0a746920` **LEZ-10**: senza `?c=` la Regia inventava un canale nuovo a ogni caricamento: ricaricarla lasciava
  la proiezione sul muro ad aspettare una Regia che non c'era più (e «Apri proiezione» ne apriva un'altra), e
  la lezione ripartiva dalla slide 1 della lezione inventata, anche con un file aperto. Ora il canale si scrive
  nell'indirizzo (`history.replaceState`), e slide, tempo della lezione e file aperto restano per la scheda in
  `sessionStorage` (`apps/lezioni/src/regia/session.ts`, 3 test). e2e «a reload of the Regia keeps its
  channel…».
- `29a8e102` **LEZ-8, LEZ-9, LEZ-13**: `Segmented` di `packages/ui` non aveva stile in Lezioni (gli altri
  strumenti lo stilano da sé): pulsanti del browser, la scelta del tema nell'anteprima e Testo/Parlato nel
  gobbo non si vedevano, e nello schema scuro il grigio falliva il contrasto (4,34:1). A 320 px scorrevano di
  lato l'anteprima, la riga «Poi» della Regia e la tabella della scaletta (1.4.10). La nota in corsivo della
  dispensa nello schema scuro prendeva `--muted` sul foglio bianco (2,17:1). Nuovo `apps/lezioni/e2e/narrow.alone.ts`:
  ogni pagina a 320 px, chiaro e scuro, niente scorrimento di lato e axe.
- `ad9e19f5` **LEZ-11**: Scrivi teneva una sola slide ritirata: ritirarne una seconda perdeva la prima, che
  non si poteva più rimettere. Ora le tiene tutte (l'ultima in cima) e «Rimettila» le riporta una per volta.

**Lasciati aperti** (non corretti qui):

- **Due schede di Scrivi** sulla stessa lezione: l'ultima che scrive vince nel browser (`ToolWorkspace` di
  `packages/tool-kit` non ascolta l'evento `storage`). È del pacchetto comune a tutti gli strumenti; l'unione per
  slide di LEZ-4 servirà con il cassetto (LEZ-7).
- **Le slide ritirate** vivono solo nella pagina: ricaricando Scrivi non si rimettono più (la lezione salvata è
  giusta, senza di loro).
- **Due Regie sullo stesso `?c=`** rispondono entrambe alla proiezione: il muro segue l'ultima che scrive. Raro
  (bisogna copiare l'indirizzo), ma una Regia potrebbe dire «c'è già un'altra Regia su questo canale».
- **Una seconda proiezione che si chiude** fa dire alla Regia «Proiettore spento» finché la prima non batte di
  nuovo (al più 2,5 s).
- **Regia chiusa senza `pagehide`** (un crash): il muro resta «collegato» sull'ultima slide; manca un battito
  della Regia verso il muro.

**Controlli**: `TURBO_FORCE=true pnpm check` verde a ogni commit (il pre-commit lo rilancia); e2e dell'app da
solo 19/19 su :3602 (prima 15, più 4: Regia ricaricata, 320 px chiaro e scuro, scelta del tema visibile; il
test di Scrivi ora ritira due slide). Next 16.4.2 si ferma al primo `next build` con l'avviso di sicurezza e
passa al secondo, come sempre: non aggiornato. Nessun server lasciato acceso.

**Riga del diario in più**: `23/11 · Review LEZ-8…11, LEZ-13: tre correzioni (la Regia ricaricata tiene canale,
slide, tempo e file, il muro continua; Segmented stilato, niente scorrimento di lato a 320 px, nota della
dispensa leggibile nello scuro; Scrivi tiene tutte le slide ritirate); e2e narrow.alone.ts; aperti: due schede
di Scrivi, risposta della pausa nel messaggio, battito della Regia verso il muro.`
