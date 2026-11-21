# LEZ-2 — «Lezioni»: la proiezione toglie le note, per tipo

- Priorità: P1
- Area: Strumenti separati › Lezioni (pacchetto L0)
- Modo: entrambi
- Livello: facile
- Chi: —
- File: un file nuovo src/project.ts in packages/lesson-deck (dopo LEZ-1), con il suo test; `ProjectedDeck`
  nel file dei contratti della presentazione (LEZ-1)
- Esempio: in arthistory la proiezione riceve un tipo senza note, tolte sul server (piano
  `docs/plans/2026-11-21-lezioni.md` §1); le regole pure di `packages/test-paper/src/model.ts`
- Controllo: test del pacchetto (su molte presentazioni inventate, nessuna chiave delle note sopravvive nel
  risultato, nemmeno annidata), `pnpm check`

La Regia manda alla proiezione slide già proiettate, e la pagina della proiezione non carica mai le note (piano
§2.3). La stessa funzione serve al server per ciò che leggono gli studenti (LEZ-19).

Fatto quando:

1. `projectSlide(slide, audience)` e `projectDeck(deck, audience)` con `audience` fra `wall`, `students`,
   `families`: tolgono `notes` (testo di studio, note private, pagine) e le slide nascoste; la didascalia
   rinviata toglie anche l'attribuzione sul muro.
2. Le immagini seguono la tabella del piano §4: per `families` un'immagine art. 70-bis diventa segnaposto con
   didascalia; per `students` e `families` un'immagine con licenza sconosciuta o base «nessuna» non esce.
3. `ProjectedDeck` è uno zod `strict()` senza campi delle note: un campo in più fa fallire la validazione.
4. Un test genera presentazioni inventate con ogni campo pieno e controlla che nel JSON proiettato non ci sia
   nessuna chiave `notes`, `study`, `private`, `pages`.
