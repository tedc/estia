# LEZ-40 — La mappa dei concetti: un genere del cassetto, da sola o dentro una lezione

- Priorità: P2
- Area: Strumenti separati › Lezioni
- Modo: entrambi
- Livello: media
- Chi: —
- File: packages/lesson-deck (il modello della mappa); il genere `concept_map` del cassetto di TOOL-48 (in fondo ai
  generi, migrazione rivista e additiva se il genere è un enumerato del database); la pagina Stampa in apps/lezioni
- Esempio: la mappa di arthistory (piano `docs/plans/2026-11-21-lezioni.md` §1): il filo rosso al centro, 8–12 concetti, archi con il verbo
- Controllo: test del modello (nodi e archi validi), e2e (una mappa da sola salvata nel cassetto, la stessa
  inserita in una lezione, stampa con e senza immagini), `pnpm check`

Uno strumento compensativo (DSA, PDP): costruito senza AI, scritto dal docente o dall'agente nel file. Dalla
decisione 2026-11-21 «Il cassetto del docente» la mappa è **un genere suo** del cassetto (`concept_map`): si
crea e si salva da sola, con versioni e ritiro come ogni elemento, e si inserisce in una lezione. Dipende da
TOOL-48 e LEZ-1.

Fatto quando:

1. Il modello della mappa: nodi (testo, nota, tipo) e archi (da, a, verbo), con lo zod del genere.
2. **Da sola**: il genere `concept_map` è aggiunto in fondo ai generi del cassetto; una mappa si crea, si salva
   con una versione nuova e si ritira con motivo.
3. **Dentro una lezione**: una presentazione inserisce una mappa del cassetto (riferimento all'elemento e alla
   versione) o ne tiene una sua, facoltativa; il filo rosso della lezione è il centro.
4. Stampa con o senza immagini; una versione «solo legami» per le verifiche.
5. Testo alternativo della mappa come elenco dei legami.
