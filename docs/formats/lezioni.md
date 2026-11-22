# Il file di una presentazione di «Lezioni» (formato 1)

Una presentazione a slide di «Lezioni» è **un file JSON**, scritto dallo strumento, da un agente o a mano. Lo
leggono uguale lo strumento, il registro (il cassetto del docente, genere `lesson_deck`) e l'API. Questa pagina
basta per scriverne uno senza leggere il codice. Piano: `docs/plans/2026-11-21-lezioni.md` §4.

Chi legge il file: `fromFile` in `packages/lesson-deck/src/file.ts` e lo zod `LessonDeckSchema` in
`packages/contracts/src/lesson-deck.ts` (un test li tiene d'accordo). Il primo controllo su ogni file è il campo
`format`.

## Regole generali

- **Il formato.** `"format": 1` è obbligatorio. Un file di formato più nuovo si rifiuta con «aggiorna lo
  strumento»; un file senza `format` o con un valore strano non è un file di «Lezioni».
- **Quello che manca vale il suo vuoto**: un testo manca → `""`; un elenco → `[]`; un vero o falso → `false`;
  un campo che ammette `null` → `null`. Si possono quindi scrivere solo i campi che servono.
- **I testi non sono mai `null`**: si scrive `""` (solo i campi segnati «o null» ammettono `null`).
- **Chiavi sconosciute**: si ignorano e non si salvano.
- **Valori degli elenchi**: i valori conosciuti sono quelli sotto; un valore che questa versione non conosce
  (scritto da una versione più nuova) si tiene, e le regole lo trattano come il valore più prudente: una
  licenza sconosciuta come `unknown`, una base sconosciuta come `none` (l'immagine non si pubblica).
- **Niente nomi di studenti**, mai. Negli esempi del repository solo testi inventati e immagini proprie, CC0 o
  in pubblico dominio.
- **Gli errori dicono il posto**: `slides[1].images[0].ref: deve essere un testo non vuoto.`

## La presentazione

| Campo         | Tipo                      | Che cosa                                                                   |
|---------------|---------------------------|----------------------------------------------------------------------------|
| `format`      | `1`                       | obbligatorio                                                               |
| `deckId`      | testo, facoltativo        | l'id della presentazione nel cassetto, se il file viene da lì              |
| `basedOn`     | intero ≥ 1, facoltativo   | la versione da cui è stato esportato: ricaricato, diventa la versione dopo |
| `title`       | testo                     | il titolo                                                                  |
| `summary`     | testo                     | due o tre frasi di apertura                                                |
| `thread`      | testo                     | il «filo rosso»: la tesi dell'ora in una frase, centro della mappa         |
| `kind`        | `lesson`, `rapid`         | `rapid` è la lezione breve (15–30 minuti) che scorre come una pagina sola  |
| `subject`     | testo o null              | la materia                                                                 |
| `schoolLevel` | testo o null              | l'ordine di scuola                                                         |
| `year`        | intero ≥ 1 o null         | l'anno di corso                                                            |
| `pages`       | testo o null              | le pagine del libro di tutta la lezione                                    |
| `homework`    | testo                     | i compiti, in una frase, scritti dal docente (mai calcolati da soli)       |
| `preset`      | testo, iniziale `generic` | le regole che la controllano: `generic`, `storia-arte`, …                  |
| `slides`      | elenco di slide           | in ordine                                                                  |

## La slide

| Campo           | Tipo                | Che cosa                                                                 |
|-----------------|---------------------|--------------------------------------------------------------------------|
| `id`            | testo, obbligatorio | stabile e corto: da 1 a 40 lettere, cifre, `-` o `_`; unico nel file     |
| `section`       | testo               | la sezione del preset (apertura, contesto, opera, …)                     |
| `title`         | testo               | il titolo sul muro                                                       |
| `move`          | mossa o null        | che cosa fa la classe (sotto)                                            |
| `minutes`       | numero ≥ 0 o null   | i minuti previsti                                                        |
| `hidden`        | vero o falso        | nascosta: non si proietta e non la vedono gli studenti                   |
| `text`          | testo               | il testo proiettato                                                      |
| `keyPoints`     | elenco di testi     | i punti chiave                                                           |
| `card`          | scheda o null       | `{ "template": "opera", "fields": { "title": "…" } }`: modello e campi   |
| `images`        | elenco di immagini  | la prima è la principale, le altre i dettagli, in ordine                 |
| `deferCaption`  | vero o falso        | sul muro niente didascalia né attribuzione (il nome darebbe la risposta) |
| `otherSubjects` | testo               | i collegamenti con altre materie                                         |
| `today`         | testo               | «Il guizzo»: il legame con l'oggi                                        |
| `resources`     | elenco              | `{ "title": "…", "url": "…" }` (l'indirizzo è obbligatorio): per casa    |
| `pause`         | pausa o null        | la domanda su cui la lezione si ferma (sotto)                            |
| `game`          | gioco o null        | il gioco sulla slide (sotto)                                             |
| `notes`         | note                | **mai sul muro**: il gobbo del docente (sotto)                           |

Una slide senza `id` (un file scritto a mano) riceve un id stabile ricavato dal titolo: lo stesso file ha
sempre gli stessi id, e un avviso lo dice.

**Mosse** (`move`): `explain` (espongo), `ask` (domando), `compare` (confronto), `observe` (osservazione
guidata), `video`, `activity` (attività), `change_of_pace` (cambio di passo), `check` (verifica). Nomi,
suggerimenti e quali sono passive stanno nelle regole del preset.

## Le note: il gobbo

| Campo                     | Che cosa                                                                  |
|---------------------------|---------------------------------------------------------------------------|
| `notes.study`             | il testo di studio, scritto come un libro: Regia e dispensa, mai sul muro |
| `notes.private`           | solo per il docente: mai sul muro, mai nella dispensa, mai agli studenti  |
| `notes.private.direction` | come condurre: dove puntare, che cosa chiedere, il piano B                |
| `notes.private.spoken`    | la slide raccontata a voce                                                |
| `notes.private.questions` | «Se te lo chiedono»: `{ "q": "…", "a": "…" }`                             |
| `notes.private.dates`     | elenco di date da ricordare                                               |
| `notes.private.further`   | approfondimenti                                                           |
| `notes.private.links`     | collegamenti                                                              |
| `notes.pages`             | le pagine del libro di questa slide, già pulite: «pagine 99-104»          |

## L'immagine

| Campo         | Tipo                      | Che cosa                                                                             |
|---------------|---------------------------|--------------------------------------------------------------------------------------|
| `source`      | obbligatorio              | `attachment` (allegato del registro), `commons`, `url`, `embedded` (solo da soli)    |
| `ref`         | testo, obbligatorio       | l'id dell'allegato, il nome su Commons senza «File:», l'indirizzo o il data URL      |
| `caption`     | testo                     | il soggetto: è anche il testo alternativo                                            |
| `pickedBy`    | `teacher`, `agent` o null | `teacher`: scelta dal docente, un'unione non la toglie mai                           |
| `licence`     | iniziale `unknown`        | `public_domain`, `cc0`, `cc_by`, `cc_by_sa`, `own`, `all_rights_reserved`, `unknown` |
| `basis`       | iniziale `none`           | la base legale dell'uso: `licence`, `art70bis` (l. 633/1941), `none`                 |
| `origin`      | o null                    | `publisher_plate` (tavola del libro), `commons`, `teacher_photo`, `web`              |
| `author`      | testo                     | l'autore                                                                             |
| `attribution` | testo                     | la riga che la licenza chiede («Autore, CC BY 4.0»)                                  |
| `citation`    | testo                     | la fonte, per la pagina dei crediti                                                  |

Un'immagine con licenza `unknown` o base `none` resta agli occhi del docente (Regia e proiezione in classe):
non si pubblica agli studenti né alle famiglie. Un'immagine `art70bis` alle famiglie diventa un segnaposto con
la didascalia, e non sta mai in un sito statico.

## Che cosa esce dalla Regia: la proiezione

Il muro, gli studenti e le famiglie non ricevono mai il file: ricevono la sua **proiezione**
(`projectDeck(deck, audience)` in `packages/lesson-deck/src/project.ts`, validata da `ProjectedDeckSchema` in
`packages/contracts/src/lesson-deck.ts`, stretto: un campo in più fa fallire la validazione).

| Che cosa                                     | `wall` (muro)                                  | `students` | `families`                   |
|----------------------------------------------|------------------------------------------------|------------|------------------------------|
| `notes` (studio, private, pagine), `pages`   | mai                                            | mai        | mai                          |
| slide `hidden`                               | no                                             | no         | no                           |
| `deckId`, `basedOn`, `preset`, `pickedBy`    | no                                             | no         | no                           |
| immagine `art70bis`                          | sì                                             | sì         | segnaposto con la didascalia |
| immagine con licenza `unknown` o base `none` | sì                                             | no         | no                           |
| didascalia rinviata (`deferCaption`)         | senza didascalia, autore, attribuzione e fonte | intera     | intera                       |

Quando un'immagine non esce, i giochi che la indicavano (`image`) puntano a `null` e gli altri indici seguono
l'elenco proiettato.

## La pausa e il gioco

**Pausa** (`pause`): `kind` `closed` (tre opzioni, A B C) o `open` (si risponde sul foglio), obbligatorio;
`question`; `options` (elenco); `correct` (indice della giusta, da 0, o null); `answer` (la risposta attesa o
che cosa dire dopo); `competence` (un codice del preset o null).

**Gioco** (`game`), uno di tre per `kind`; un gioco di un tipo che questa versione non conosce si toglie con un
avviso.

- `cards`: `question`, `vote` (si contano le mani alzate prima di girare), `cards`: elenco di
  `{ "image": 1, "label": "…", "title": "…", "text": "…", "tone": "neutral" }` (`image` è l'indice in `images`
  o null; `tone` fra `neutral`, `orange`, `gold`, `green`).
- `timeline`: `question`, `stops`: elenco di `{ "year": "1455", "title": "…", "text": "…", "image": null, "row":
  "above" }` (`row` `above`, `below` o null).
- `points`: `question`, `points`: elenco di `{ "x": 40, "y": 60, "title": "…", "text": "…" }`, con x e y in
  percentuale (da 0 a 100) sull'immagine principale.

## Esempio (inventato)

Un file scritto da un agente, con i soli campi che servono (il resto vale il suo vuoto). Il test
`packages/lesson-deck/src/file.test.ts` legge questo esempio: se non si legge più, il test fallisce.

```json
{
  "format": 1,
  "title": "Il ciclo dell’acqua",
  "summary": "Dove va l’acqua che evapora dal mare, e come torna a terra.",
  "thread": "L’acqua non si consuma: cambia stato e si sposta.",
  "subject": "Scienze",
  "year": 1,
  "homework": "Disegna il ciclo dell’acqua sul quaderno con le quattro parole della lezione.",
  "slides": [
    {
      "id": "s1",
      "section": "apertura",
      "title": "Dove finisce una pozzanghera?",
      "move": "ask",
      "minutes": 4,
      "text": "Ieri c’era una pozzanghera in cortile. Oggi non c’è più. Dove è andata?",
      "notes": {
        "study": "L’acqua della pozzanghera non è sparita: è diventata vapore, un gas invisibile.",
        "private": {
          "direction": "Lascia rispondere almeno tre persone prima di dire «evaporazione».",
          "questions": [{ "q": "E se fa freddo?", "a": "Evapora lo stesso, più lentamente." }]
        },
        "pages": "pagina 40"
      }
    },
    {
      "id": "s2",
      "section": "contenuto",
      "title": "Quattro passaggi",
      "move": "explain",
      "minutes": 10,
      "text": "Il sole scalda il mare, il vapore sale, si raffredda e forma le nuvole; poi piove.",
      "keyPoints": ["Evaporazione", "Condensazione", "Precipitazione", "Scorrimento"],
      "card": { "template": "scheda", "fields": { "title": "Il ciclo dell’acqua" } },
      "images": [
        {
          "source": "url",
          "ref": "https://example.org/disegni/ciclo-acqua.png",
          "caption": "Il ciclo dell’acqua disegnato alla lavagna: mare, nuvola, pioggia, fiume.",
          "pickedBy": "teacher",
          "licence": "own",
          "basis": "licence",
          "origin": "teacher_photo",
          "author": "Il docente"
        }
      ],
      "today": "Il bucato steso asciuga per la stessa ragione.",
      "pause": {
        "kind": "closed",
        "question": "Che cosa forma le nuvole?",
        "options": ["Il vapore che si raffredda", "Il fumo", "La sabbia"],
        "correct": 0,
        "answer": "Il vapore si raffredda in alto e diventa goccioline."
      },
      "notes": { "study": "Il motore del ciclo è il sole.", "pages": "pagine 41-44" }
    }
  ]
}
```

## Forma canonica, differenze e unione

Due versioni della stessa presentazione si confrontano sulla **forma canonica** (`canonicalDeck`,
`canonicalJson` in `packages/lesson-deck/src/merge.ts`): chiavi ordinate; `null`, assenti, `""`, `false`,
`[]` e `{}` tolti dagli oggetti; `\r\n` scritto `\n`; dentro un elenco ogni elemento resta al suo posto.
`deckId` e `basedOn` restano fuori: lo stesso contenuto ha la stessa forma da qualunque versione venga.
L'impronta è lo SHA-256 di `canonicalJson`, calcolato dall'API (LEZ-6); il pacchetto non calcola hash.

`mergeDecks(base, mine, theirs, choices)` unisce per id di slide e campo per campo (le note per riquadro:
`notes.study`, `notes.private.direction`, …). Slide e campi diversi si uniscono da soli; lo stesso campo della
stessa slide cambiato dalle due parti è un conflitto con le scelte «mio», «l’altro» e, per testi ed elenchi,
«tutti e due nella regia» (gli elenchi si uniscono senza doppi; il testo dell'altra parte va nella regia della
slide). Un'immagine con `pickedBy: "teacher"` non cade mai da sola: se una parte la toglie, è un conflitto, e
finché il docente non sceglie restano le immagini delle due parti. Una slide tolta da una parte e cambiata
dall'altra (o con un'immagine del docente) resta finché il docente non sceglie. Gli id dei conflitti sono
stabili: `s3:notes.study`, `s3:slide`, `deck:title`, `deck:order`.

## Cambiare il formato

Un campo facoltativo nuovo non cambia il formato (i lettori vecchi lo ignorano). Un cambio che un lettore
vecchio leggerebbe male porta `format` a 2, con il passo da 1 a 2 in `migrate`
(`packages/lesson-deck/src/file.ts`). In entrambi i casi: `model.ts`, `file.ts`, lo zod e questa pagina insieme
(`packages/lesson-deck/AGENTS.md`).
