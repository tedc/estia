# Il file di una presentazione di «Lezioni» (formato 1)

Una presentazione a slide di «Lezioni» è **un file JSON**, scritto dallo strumento, da un agente o a mano. Lo
leggono uguale lo strumento, il registro (il cassetto del docente, genere `lesson_deck`) e l'API. Questa pagina
basta per scriverne uno senza leggere il codice. Piano: `docs/plans/2026-11-21-lezioni.md` §4.

Chi legge il file: `fromFile` in `packages/lesson-deck/src/file.ts` e lo zod `LessonDeckSchema` in
`packages/contracts/src/lesson-deck.ts` (un test li tiene d'accordo). Il primo controllo su ogni file è il campo
`format`.

**Salvato dallo strumento.** L'editor (`/scrivi/`) salva su file e su Drive la stessa presentazione dentro la
busta degli strumenti: `{"format": "estia-tool", "tool": "lessons", "version": 1, "savedAt": …, "data": <la
presentazione>}`. L'editor e la Regia aprono tutti e due i modi («Apri un file di lezione»,
`readLessonText` in `apps/lezioni/src/editor/lesson-file.ts`); un agente può scrivere la presentazione da sola.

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
| campi della scheda con `projected: false`    | no (con `templates`, come fa lo strumento)     | sì         | sì                           |

Quando un'immagine non esce, i giochi che la indicavano (`image`) puntano a `null` e gli altri indici seguono
l'elenco proiettato.

Per il muro lo strumento passa i modelli di scheda delle regole della presentazione
(`projectDeck(deck, 'wall', { templates })`, `apps/lezioni/src/canvas/wall.ts`): restano solo i campi che il
modello segna `projected`, nell'ordine del modello, e niente di una scheda con un modello sconosciuto. Senza
`templates` la scheda passa intera. La pausa arriva al muro con la risposta, ma il muro la disegna solo quando
la Regia la svela: lo stato della proiezione ha `pause` fra `off` (la slide), `question` (domanda e opzioni) e
`answer` (con la risposta e l'opzione giusta scritta «giusta»), e torna `off` a ogni cambio di slide. Nella
Regia la fa girare il tasto D (la domanda) o il bottone nel riquadro della pausa.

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
          "licence": "public_domain",
          "basis": "licence",
          "origin": "web",
          "author": "Autore inventato"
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

## I controlli: consigli, e che cosa serve per pubblicare

`checkDeck(deck, rules)` e `checkFile(file, rules)` (`packages/lesson-deck/src/check.ts`) danno un elenco di
`{code, severity, slideId, field, message}`: `field` è il percorso nel file (`notes.study`, `images[1].basis`),
`message` è in italiano. I controlli sono **consigli** (`advice`): non bloccano mai il salvataggio né la
lezione. Solo tre sono `needed_to_publish`, e fermano solo la pubblicazione agli studenti: `file_invalid`,
`image_basis_missing` (base `none`), `image_licence_unknown`. Le slide nascoste non si controllano. I codici
sono stabili: si aggiungono in fondo, mai si rinominano.

| Codice                       | Quando                                                                       |
|------------------------------|------------------------------------------------------------------------------|
| `file_invalid`               | il file non si legge (JSON rotto, campo sbagliato): il messaggio dà il posto |
| `file_migrated`              | il file si legge con un avviso (slide senza id, gioco sconosciuto tolto)     |
| `preset_unknown`             | `preset` non è fra quelli del repository: si controlla con `generic`         |
| `deck_title_missing`         | manca il titolo                                                              |
| `deck_slide_count`           | troppe o troppo poche slide per il tipo (`kind`)                             |
| `deck_minutes`               | la somma dei minuti è fuori dalla misura del tipo                            |
| `image_basis_missing`        | un'immagine ha base `none` (serve per pubblicare)                            |
| `image_licence_unknown`      | un'immagine ha licenza `unknown` (serve per pubblicare)                      |
| `image_caption_missing`      | un'immagine senza didascalia (è anche il testo alternativo)                  |
| `section_unknown`            | sezione vuota o non del preset                                               |
| `section_count`              | una sezione ha meno o più slide di quelle ammesse                            |
| `section_order`              | una sezione viene dopo sezioni di una fase successiva                        |
| `section_card_missing`       | la sezione chiede una scheda (una slide «opera» ha la scheda «Opera»)        |
| `move_missing`               | manca la mossa                                                               |
| `move_unknown`               | la mossa non è del preset                                                    |
| `minutes_missing`            | mancano i minuti                                                             |
| `passive_streak`             | troppe mosse passive di fila                                                 |
| `text_too_long`              | testo proiettato oltre il limite                                             |
| `key_points_count`           | punti chiave fuori dal numero (una slide di sola immagine può non averne)    |
| `key_point_too_long`         | un punto chiave oltre il limite                                              |
| `study_short`                | testo di studio mancante o più corto del minimo                              |
| `study_too_long`             | più parole per minuto di slide del limite                                    |
| `card_template_unknown`      | la scheda non è fra quelle del preset                                        |
| `card_field_missing`         | manca un campo obbligatorio della scheda                                     |
| `card_photos_few`            | meno foto di quante ne chiede la scheda (una scultura: tre)                  |
| `pause_question_missing`     | la pausa non ha la domanda                                                   |
| `pause_closed_incomplete`    | pausa chiusa senza tre opzioni o senza la giusta                             |
| `pause_open_with_options`    | pausa aperta con delle opzioni                                               |
| `pause_competence_unknown`   | la competenza della pausa non è del preset                                   |
| `game_image_missing`         | il gioco indica un'immagine che la slide non ha                              |
| `teacher_local_work_missing` | regola del docente: nessuna opera dei suoi luoghi                            |
| `teacher_local_work_minutes` | regola del docente: un'opera del territorio ha meno minuti delle altre       |
| `teacher_study_short`        | regola del docente: testo di studio più corto di quello che vuole            |
| `teacher_incursion_missing`  | regola del docente: troppo poche slide con «Il guizzo»                       |
| `teacher_pages_missing`      | regola del docente: mancano le pagine del libro                              |

**Le regole sono dati** (`packages/lesson-deck/src/presets.ts`), in tre strati uniti da
`resolveRules(preset, school, teacher)`:

1. il **preset** del repository: `generic` (sezioni apertura, contenuto, attività, verifica, sintesi; la scheda
   «Scheda») e `storia-arte` (aggancio, contesto, artista, opera, confronto, tappa, significato, oggi,
   itinerario; le schede «Scheda» e «Opera», con tre livelli di lettura e tre foto per sculture e
   architetture). `storia-arte` non porta luoghi, libro adottato né materie di un indirizzo;
2. la **scuola** (LEZ-39, vuoto per ora): cambia ogni numero, le sezioni, le mosse, le schede, le competenze,
   e spegne un consiglio;
3. il **docente**: solo più largo (spegne un consiglio, alza un tetto, abbassa un minimo, non chiede più
   l'ordine delle sezioni), mai più severo della scuola; più le sue **regole personali**, solo consigli e
   invisibili agli altri: i suoi luoghi e «prima le opere del territorio», la lunghezza del testo di studio,
   le «incursioni» nel presente, le pagine del libro su ogni slide.

Le regole contengono: sezioni (fase, minimo e massimo, scheda attesa), mosse (nome, suggerimento, passiva o
attiva), misure per `kind` (slide e minuti, ordine e conteggi delle sezioni), limiti (`textMaxChars`,
`keyPointsMin`, `keyPointsMax`, `keyPointMaxChars`, `studyMinChars`, `studyWordsPerMinute`,
`maxPassiveStreak`; `null` è nessun limite), modelli di scheda, competenze delle pause, materie per «Altre
materie», consigli spenti (`checks`) e regole personali (`personal`). Un `kind` sconosciuto si misura come
`lesson`.

## Il controllo da riga di comando: check-deck

Chi scrive un file fuori dallo strumento (a mano o con un agente) lo controlla così, dalla radice del
repository:

```sh
pnpm --filter @registro/lezioni check-deck lezione.json [altra.json …] [--preset storia-arte]
```

Il preset è quello del campo `preset` del file, o quello di `--preset`. Per ogni file una riga di testa
(`✓` o `✗`, slide, minuti, errori, avvisi) e una riga per rilievo, prima gli errori:

```text
✗ lezione.json · 2 slide, 14′ · 1 errore · 2 avvisi
   ERRORE  riga 78 · slide s2 · images[0].basis · image_basis_missing · Slide 2 «Quattro passaggi»: …
   AVVISO  riga 13 · slides · deck_minutes · La lezione dura 14 minuti, per questo tipo ne servono da 30 a 55.
```

**ERRORE** è un file rotto o ciò che serve per pubblicare (`needed_to_publish`); **AVVISO** è un consiglio. La
riga è quella del campo nel file, o della sua slide se il campo manca. Il comando esce con 1 solo se c'è un
ERRORE (con 2 se è chiamato male). Gli agenti lo usano con due comandi: `.opencode/commands/lezione-scrivi.md`
(scrivere una lezione finché non ci sono ERRORE) e `.opencode/commands/lezione-valida.md` (correggere solo gli
ERRORE, senza riscrivere né riordinare).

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
