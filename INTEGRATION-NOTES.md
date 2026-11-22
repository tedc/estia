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
