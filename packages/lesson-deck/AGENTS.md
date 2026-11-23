# packages/lesson-deck (L0)

Le regole di una presentazione a slide di «Lezioni» (piano `docs/plans/2026-11-21-lezioni.md` §4), pure: le
useranno lo strumento («Lezioni», LEZ-8 e seguenti), il registro (il genere `lesson_deck` del cassetto di
TOOL-48) e l'API, tutti uguali. Nessuna dipendenza, nemmeno i built-in di Node: gira nel browser
(`pnpm layers`, regola `lesson-deck-is-pure`). `packages/domain` non lo importa: sono pari di livello.
Sorgente TypeScript, compilato da chi lo usa.

| File                | Che cosa                                                                                             |
|---------------------|------------------------------------------------------------------------------------------------------|
| `src/model.ts`      | la presentazione, la slide, l'immagine, il modello di scheda; gli enumerati `LESSON_*`               |
| `src/file.ts`       | il file v1: `toFile`, `fromFile`, `migrate` (id stabili a chi non li ha), `parseDeck`                |
| `src/project.ts`    | `projectSlide`, `projectDeck` per `wall`, `students`, `families`: niente note, regole delle immagini, |
|                     | e con `templates` il muro senza i campi della scheda non proiettati                                  |
| `src/presets.ts`    | le regole come dati: preset `generic` e `storia-arte`, schede «Scheda» e «Opera», `resolveRules`     |
| `src/check.ts`      | `checkDeck`, `checkFile`, `canPublish`: consigli con codici stabili `LESSON_CHECK_CODES`             |
| `src/merge.ts`      | `canonicalDeck`, `canonicalJson` (per l'impronta), `diffDecks`, `mergeDecks` per id di slide         |
| `src/presenter.ts`  | i messaggi fra Regia e proiezione, `reducePresenter`, `regiaReceive`, `projectorReceive`, battito    |
| `src/print.ts`      | la Stampa: `handout` (slide scelte, testo di studio, scheda, immagini per gli studenti, crediti),    |
|                     | `outline` (con il totale), `answerSheet` e `pauseNumbers` (i numeri della Regia), `shownSlides`      |
| `src/sample.ts`     | la presentazione d'esempio, inventata (la stessa di `docs/formats/lezioni.md`)                       |
| `src/fake-decks.ts` | presentazioni inventate con ogni campo pieno, per i test (non esportate)                             |

## Regole

- **Due testi del gobbo**: `notes.study` (Regia e dispensa) e `notes.private` (solo il docente); `handout`
  prende solo `notes.study`, mai `notes.private` né `notes.pages` (un test lo prova su 40 lezioni inventate).
  Le note non vanno mai sul muro né agli studenti: lo fa la proiezione (LEZ-2), non chi disegna.
- **Enumerati aperti**: si aggiunge in fondo, mai si rinomina; chi legge tiene un valore sconosciuto come testo
  e le regole lo trattano come il valore più prudente (licenza sconosciuta, base «nessuna»).
- **Due lettori, uno stesso file**: `fromFile` qui e `LessonDeckSchema` in `packages/contracts/src/lesson-deck.ts`.
  Un campo nuovo va in `model.ts`, in `file.ts`, nello zod e in `docs/formats/lezioni.md`; il test
  `src/file.test.ts` dice se i due lettori non sono più d'accordo. Un campo facoltativo nuovo non cambia il
  formato; un cambio che un lettore vecchio leggerebbe male sì, con il suo passo in `migrate`.
- **Niente nomi di studenti**, niente immagini vere negli esempi: solo inventate, proprie o in pubblico dominio.
- **La Regia decide**: lo stato della proiezione cambia solo con `reducePresenter` nella Regia; i comandi sul
  muro sono proposte (`regiaReceive`). Lo stato non porta mai le note: la proiezione legge le slide già proiettate.
  La pausa (`pause`: `off`, `question`, `answer`) la muove solo la Regia, e torna `off` a ogni cambio di slide:
  il muro non può chiedere la risposta.
- **I controlli sono consigli**: non bloccano mai il salvataggio né la lezione. Solo `LESSON_PUBLISH_CHECKS`
  (base legale e licenza delle immagini, file rotto) fermano la pubblicazione agli studenti, e nessuno strato
  li spegne. Un codice nuovo va in fondo a `LESSON_CHECK_CODES`, con un caso in `src/check.test.ts` (con e
  senza l'errore) e una riga in `docs/formats/lezioni.md`. Niente scelte di una scuola o di un docente nei
  preset: luoghi, libro adottato e materie di un indirizzo sono regole personali o parametri della scuola.
- **Due modi di importarlo**: gli strumenti (Next, vitest, tsx) leggono il sorgente (`import`); l'API lo
  richiede compilato in CommonJS (`require` → `dist/`, `pnpm --filter @registro/lesson-deck build`, che turbo
  lancia prima dell'API), così il cassetto (LEZ-6) usa `canonicalJson` e `mergeDecks` di qui e l'impronta e
  l’unione sono le stesse nel browser e sul server; un `package.json` scritto in `dist/` dalla build lo segna `commonjs`.
- Test: `pnpm --filter @registro/lesson-deck test`.
