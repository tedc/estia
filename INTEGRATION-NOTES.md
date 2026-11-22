# Note per l'integrazione: ramo lane/lezioni (22/11)

Schede LEZ-1 e LEZ-2 del piano `docs/plans/2026-11-21-lezioni.md` (fase 2, il pacchetto puro: non aspetta
TOOL-48, decisione LEZ-20). Nessuna migrazione, nessuna tabella, nessun prefisso di id nuovo. Check con
`TURBO_FORCE=true pnpm check` verde sul database `registro_test_lezioni`.

## Fuori scheda: il foglio delle supplenze di domenica

`apps/api/src/cover-sheet/cover-sheet.e2e.test.ts` falliva di domenica (5 test): il foglio è del giorno e la
scuola di prova ha le lezioni da lunedì a sabato (`lesson_weekdays` iniziale), quindi di domenica non ci sono
ore. La suite ora si salta di domenica, come già fuori dall'anno 2026/27. Stesso problema già noto per gli e2e
della webapp in `docs/known-issues.md`; l'integratore può aggiungere lì una riga per l'API.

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

(vedi sotto, dopo il secondo commit)
