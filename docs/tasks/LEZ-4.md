# LEZ-4 — «Lezioni»: forma canonica, differenze e unione per slide

- Priorità: P1
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: media
- Chi: —
- File: un file nuovo src/merge.ts in packages/lesson-deck (dopo LEZ-1), con il suo test
- Esempio: l'impronta di arthistory e la regola delle immagini scelte dal docente (piano
  `docs/plans/2026-11-21-lezioni.md` §1 e §5); le versioni delle prove `packages/test-paper/src/versions.ts`
- Controllo: test del pacchetto con casi inventati (slide diverse si uniscono da sole; stesso campo, stessa slide
  è un conflitto; un'immagine `pickedBy: 'teacher'` resta anche se l'altra parte non la ha; slide spostate,
  aggiunte e tolte), `pnpm check`

In arthistory il docente scrive in linea e gli agenti sui file; un conflitto rifiutava il salvataggio e si
risolveva solo forzando, e il 21/09 un'immagine scelta in linea è andata persa. Qui si unisce per id di slide.

Fatto quando:

1. `canonicalDeck(deck)`: chiavi ordinate, `null`, stringhe vuote, `false` ed elenchi vuoti tolti, `\r\n` in
   `\n`. **Niente hash nel pacchetto**: l'API calcola l'impronta con `node:crypto` (LEZ-6), il browser con
   WebCrypto solo per confronti locali, e un test dell'API dice che i due coincidono.
2. `diffDecks(a, b)`: un elenco leggibile («slide 3 · testo di studio», «slide 5 aggiunta»).
3. `mergeDecks(base, mine, theirs)`: unione per id di slide e campo per campo; restituisce la presentazione unita
   e l'elenco dei conflitti (stesso campo della stessa slide cambiato dalle due parti), con le scelte «mio»,
   «l'altro», «tutti e due nella regia».
4. Un'immagine o un dettaglio con `pickedBy: 'teacher'` non viene mai tolto da un'unione: se l'altra parte lo ha
   tolto, è un conflitto, non una cancellazione.
