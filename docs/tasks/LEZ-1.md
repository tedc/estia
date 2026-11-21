# LEZ-1 — «Lezioni»: il pacchetto `lesson-deck`, modello e file v1

- Priorità: P1 (il pacchetto puro non aspetta TOOL-48: piano `docs/plans/2026-11-21-lezioni.md` §10)
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: media
- Chi: —
- File: un pacchetto nuovo packages/lesson-deck (package.json, src/model.ts, src/file.ts con `migrate`,
  src/index.ts, un test, AGENTS.md e il link CLAUDE.md); lo zod del contenuto in un file nuovo
  packages/contracts/src/lesson-deck.ts esportato da `packages/contracts/src/index.ts`; la regola dei livelli in
  `.dependency-cruiser.cjs`; il pacchetto in `docs/architecture.md` e nella mappa di `AGENTS.md`; il formato
  scritto in un file nuovo docs/formats/lezioni.md
- Esempio: `packages/test-paper/src/model.ts`, `packages/test-paper/src/versions.ts`,
  `packages/test-paper/AGENTS.md` e la regola `test-paper-is-pure` in `.dependency-cruiser.cjs`; il file di
  «Verifica» `apps/verifica/src/work.ts`
- Controllo: test del pacchetto (una presentazione inventata passa da file e torna uguale; un `format` più nuovo
  o sconosciuto si rifiuta con un messaggio chiaro), `pnpm layers`, `pnpm check`

Le regole di una presentazione a slide (piano §4) devono stare in un pacchetto puro che il browser, lo strumento
da solo e l'API usano uguale, come `packages/test-paper` per le prove. Qui solo i tipi e il file: proiezione,
controlli e unione sono LEZ-2, LEZ-3 e LEZ-4.

Fatto quando:

1. **Tipi** `LessonDeck`, `Slide`, `ImageRef`, `CardTemplate` come nel piano §4: `format: 1`, `deckId` e
   `basedOn` facoltativi, `kind` `lesson` o `rapid`, `id` stabile per slide, note con `study`, `private` e
   `pages`, immagini con `licence`, `basis`, `origin`, `pickedBy`. Gli enumerati sono elenchi `as const` (si
   aggiunge in fondo, mai si rinomina) e chi legge tollera valori sconosciuti.
2. **File v1**: `toFile` e `fromFile` con `migrate` (oggi solo la v1; un file senza id di slide li riceve
   stabili); lo zod in `packages/contracts` valida lo stesso contenuto e un test dice che i due accettano le stesse
   presentazioni inventate.
3. **Livelli**: la regola `lesson-deck-is-pure` (niente pacchetti, niente built-in di Node); `packages/domain`
   non lo importa.
4. **docs/formats/lezioni.md** descrive il file campo per campo con un esempio inventato (nessuna immagine o
   solo in pubblico dominio), perché un modello gratuito possa scrivere una presentazione senza leggere il codice.
