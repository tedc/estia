# apps/lezioni (L2): lo strumento «Lezioni»

Lo strumento delle lezioni a slide (piano `docs/plans/2026-11-21-lezioni.md`), un sito statico sul modello di
`apps/orario` (`.opencode/commands/nuovo-strumento.md`, `packages/ui`, la cornice di `packages/tool-kit`). Oggi
ha il **controllo da riga di comando** dei file (LEZ-14), la **tela della proiezione** con i tre temi,
l'anteprima e la pagina della proiezione (LEZ-8), la **Regia** con il gobbo e i suoi comandi (LEZ-9,
LEZ-10), l'**editor** «Scrivi» (LEZ-11), la **Stampa** (LEZ-13) e, **dentro il registro**, le lezioni nel
cassetto del docente con versioni e unione (LEZ-7). Le regole stanno tutte in `packages/lesson-deck`: qui si
legge, si chiama e si disegna.

| Percorso                                 | Che cosa                                                                                        |
|------------------------------------------|-------------------------------------------------------------------------------------------------|
| `src/check-deck.ts`                      | `checkDeckText` (righe ERRORE e AVVISO con la riga del file), `jsonLines`: niente file          |
| `scripts/check-deck.ts`                  | il comando: legge i file (dalla cartella in cui è stato scritto), stampa, codice d'uscita       |
| `src/tool.ts`                            | nome, configurazione della pubblicazione, `sessionApiUrl` per dentro il registro                |
| `src/canvas/canvas.ts`                   | la tela 1280×720, i corpi scritti, i minimi (22 e 34), `fitText`: adattamento e sforamento      |
| `src/canvas/themes.ts`                   | Lavagna, Chiara, Alto contrasto come dati; `contrast.ts` li misura                              |
| `src/canvas/wall.ts`                     | `wallDeck`: la presentazione per il muro, senza i campi della scheda non proiettati             |
| `src/canvas/channel.ts`                  | il canale fra Regia e proiezione (`BroadcastChannel`), letto con lo zod stretto                 |
| `src/canvas/keys.ts`                     | i tasti della proiezione (la stessa tabella dell'aiuto), spegnibili quelli di un carattere      |
| `src/canvas/images.ts`                   | indirizzo e testo alternativo di un'immagine (mai vuoto)                                        |
| `src/components/projected-slide.tsx`     | la slide sul muro: con e senza immagine, zoom, pausa (risposta solo se svelata)                 |
| `src/components/scaled-canvas.tsx`       | la tela scalata con una sola trasformazione; `slide-thumbnail` è la miniatura                   |
| `src/components/projector.tsx`           | la finestra sul muro: battito, «in attesa della Regia», F, i comandi che chiedono               |
| `src/regia/gobbo.ts`                     | `gobboPanels`: i riquadri del gobbo, ordine e nomi di arthistory, solo quelli pieni             |
| `src/regia/markdown.ts`                  | il Markdown leggero del testo di studio (grassetto, corsivo, elenchi, note): mai HTML           |
| `src/regia/clock.ts`                     | i tempi della slide e della lezione, «+2′ oltre», l'avviso detto una volta                      |
| `src/regia/keys.ts`                      | `REGIA_KEYS`: i tasti della Regia (la stessa tabella dell'aiuto), spegnibili                    |
| `src/regia/room.ts`                      | A−/A+ salvato per aula nel browser                                                              |
| `src/regia/session.ts`                   | la Regia ricaricata: stessa slide, tempo e file aperto (`sessionStorage` della scheda)          |
| `src/regia/open-projection.ts`           | «Apri proiezione»: 1280×720, l'altro schermo con la Window Management API se c'è                |
| `src/components/regia.tsx`               | la Regia: Sul muro adesso, Poi, gobbo, Nero, Solo slide, striscia, tempi, canale                |
| `src/components/gobbo.tsx`               | i riquadri disegnati; `light-markdown.tsx` il testo di studio                                   |
| `src/editor/edit.ts`                     | le modifiche dell'editor, pure: nuova, duplica, sposta, ritira e rimetti, immagini              |
| `src/editor/fields.ts`                   | `fieldId` e `fieldCandidates`: lo stesso id per il campo e per la voce di «Da sistemare»        |
| `src/editor/lesson-file.ts`              | `lessonFile` (busta `estia-tool`, strumento `lessons`) e `readLessonText` (busta o file)        |
| `src/editor/rhythm.ts`                   | `timeBar` e `rhythmStrip`: la durata e il ritmo a parole, le mosse passive di troppo            |
| `src/editor/to-fix.ts`                   | `toFix`: «Da sistemare» da `checkDeck`, «Serve per pubblicare» prima dei consigli               |
| `src/components/editor/scrivi.tsx`       | «Scrivi»: da solo (`ToolWorkspace`, file e Drive) o dentro il registro, se la sessione risponde |
| `src/components/editor/editor.tsx`       | l'editor: intestazione, tempo e ritmo, Da sistemare, elenco delle slide e modulo                |
| `src/drawer/drawer.ts`                   | il cassetto con la sessione (LEZ-7): elenco, apri, `saveDeck` (versione, unione, conflitto)     |
| `src/components/drawer/inside.tsx`       | dentro il registro: `useInside`, «Le tue lezioni» o l'editor con il lato «Nel registro»         |
| `src/components/drawer/deck-list.tsx`    | «Le tue lezioni»: cerca, Nuova, Apri un file, Apri, Duplica, Ritira col motivo, ritirate        |
| `src/components/drawer/merge-dialog.tsx` | il conflitto campo per campo: mio, l'altro, tutti e due nella regia (`MERGE_CHOICE_LABELS`)     |
| `src/components/editor/slide-form.tsx`   | il modulo di una slide: muro, scheda, immagini (`image-form`), note, agganci, pausa             |
| `src/editor/browser-deck.ts`             | `editorDeck`: la lezione di Scrivi da questo browser (Regia e Stampa con `?d=scrivi`)           |
| `src/components/print/stampa.tsx`        | «Stampa»: le tre viste, la scelta delle slide nell'indirizzo (`?v=`, `?s=`), «Stampa»           |
| `src/components/print/sheets.tsx`        | dispensa con i crediti, scaletta con il totale, foglio delle risposte: solo disegno             |
| `src/demo.ts`                            | la presentazione inventata dell'anteprima e dei test (disegni SVG in pubblico dominio)          |
| `src/app/`                               | `/` anteprima, `/scrivi/`, `/regia/?c=`, `/proiezione/?c=`, `/stampa/`, aiuto, privacy          |
| `src/app/print.css`                      | i fogli: bianchi a schermo, A4 in stampa, corpo mai sotto 11pt, crediti a pagina nuova          |
| `e2e/projection.alone.ts`                | da solo: anteprima, attesa, tasti col fuoco, pausa, sforamento (axe nei tre temi)               |
| `e2e/scrivi.alone.ts`                    | da solo: una lezione da zero, sposta, nascondi, ritira, Da sistemare, immagine, file            |
| `e2e/regia.alone.ts`                     | da solo: gobbo, muro guidato, tasti col fuoco e spegnibili, tempi, Solo slide, aula (axe)       |
| `e2e/stampa.alone.ts`                    | da solo: dispensa senza note e con la scelta, crediti, stampa, scaletta, foglio (axe)           |
| `e2e/narrow.alone.ts`                    | da solo: ogni pagina a 320 px, chiaro e scuro, niente scorrimento di lato (axe)                 |
| `e2e/inside.e2e.ts`                      | dentro il registro, sessione e cassetto finti: elenco, versione, unione, conflitto, ritiro      |

## Comandi

```sh
pnpm --filter @registro/lezioni check-deck lezione.json [altra.json …] [--preset storia-arte]
pnpm --filter @registro/lezioni test
pnpm --filter @registro/lezioni dev        # http://localhost:3014
pnpm --filter @registro/lezioni build      # sito statico in out/
pnpm --filter @registro/lezioni e2e:alone  # da solo, sito statico su :3240 (E2E_ALONE_PORT)
pnpm --filter @registro/lezioni e2e        # dentro il registro, sito su :3242, sessione finta su :3243
```

`check-deck` esce con 0 se non ci sono ERRORE (gli AVVISO sono consigli), con 1 se ce n'è almeno uno (un file
rotto, un'immagine senza base legale o con licenza sconosciuta), con 2 se è chiamato male. I comandi per gli
agenti che lo usano: `.opencode/commands/lezione-scrivi.md` e `.opencode/commands/lezione-valida.md`.

## Regole

- `src/` gira anche nel browser (l'editor userà le stesse righe): niente `node:` lì, solo in `scripts/`.
- Lo strumento usa il registro solo dalla sua API (`pnpm layers`, regole `tools-only-through-api` e
  `tools-stand-apart`).
- Niente nomi di studenti, niente immagini vere nei test: presentazioni inventate (`sampleDeck`, `demoDeck`).
- **Il muro riceve solo la proiezione** (`wallDeck`): mai la presentazione con le note. Chi disegna non toglie
  niente, la proiezione l'ha già fatto.
- **La tela è una sola**: muro, miniatura della Regia e dell'editor sono `ProjectedSlideView` dentro
  `ScaledCanvas`. Il testo non scende mai sotto il minimo (corpo 22, titolo 34 a misura di tela): sotto, la
  slide si segna «troppo lunga» (in parole, non solo col colore); con il testo ingrandito scorre.
- **I colori del muro solo da `themes.ts`**, misurati da `themes.test.ts` (testo 4,5:1, segni 3:1); il colore
  `mark` (l'arancio sulla lavagna) mai come `color` di un testo.
- **Il gobbo**: l'ordine e i nomi dei riquadri (`GOBBO_ORDER`) fanno parte di ciò che funziona in arthistory;
  si aggiunge un riquadro al suo posto, non si riordina. Gli indirizzi si aprono solo se sono del web
  (`safeHref`).
- **I tasti** agiscono solo mentre la proiezione (o la Regia) ha il fuoco, mai in un campo o in un dialogo;
  quelli di un carattere si spengono (WCAG 2.1.4) e ogni tasto ha la sua riga in `WALL_KEYS` (o
  `REGIA_KEYS`), che è anche l'aiuto. Nella Regia P apre la proiezione (come in arthistory), D gira la pausa.
- **L'editor** (`/scrivi/`) tiene ogni modifica nel browser (`ToolWorkspace`) e salva su file o Drive nella
  busta degli strumenti; legge anche il file di una lezione da solo (`readLessonText`), come la Regia. Ogni
  campo ha l'id di `fieldId(slide, percorso)`, lo stesso che `checkDeck` scrive in `field`: un campo nuovo
  prende il suo id da lì, così «Da sistemare» ci porta il fuoco. Niente tasti di un solo carattere
  nell'editor: si sposta una slide con Alt+↑/↓ o trascinandola, e i pulsanti fanno lo stesso.
- **Il canale resta nell'indirizzo**: senza `?c=` la Regia scrive il suo nell'indirizzo, così ricaricarla ritrova
  la proiezione già sul muro; slide, tempo della lezione e file aperto tornano da `src/regia/session.ts`.
- **A 320 px niente scorre di lato** (WCAG 1.4.10): una miniatura in una colonna stretta è `fluid`; i fogli
  della Stampa restano bianchi anche nello schema scuro, quindi niente colori dello schermo (`--muted`) lì.
- **La Stampa** sceglie e numera nel pacchetto (`handout`, `outline`, `answerSheet`, `pauseNumbers` di
  `packages/lesson-deck/src/print.ts`), qui si disegna soltanto: la dispensa non ha mai note private né pagine
  del libro perché `handout` non le dà. Le slide si contano fra quelle mostrate, come nella Regia (`?s=0` è la
  prima slide proiettata); i numeri del foglio sono quelli del gobbo. Tutto nell'indirizzo, niente stato.
- **Un'immagine scelta dal docente** porta `pickedBy: 'teacher'` (`newImage`, `updateImage` quando cambia il
  file): un'unione non la toglie. Senza licenza o base si salva e si proietta, e dice «Serve per pubblicare».
- **Dentro il registro** (pubblicato con `NEXT_PUBLIC_REGISTER_SESSION_API_URL` e una sessione che risponde a
  `GET /me/school`) «Scrivi» apre su «Le tue lezioni» del cassetto: niente Drive né «Salva su file», «Scarica» è
  un'esportazione con `deckId` e `basedOn`. «Salva» (⌘S) fa una versione; una versione più nuova salvata nel
  frattempo la unisce il registro per slide (`mergedWith`, e la pagina prende l'unione); lo stesso campo cambiato
  dalle due parti non sovrascrive mai: la pagina rilegge base e ultima e chiede campo per campo con `mergeDecks`
  del pacchetto (le stesse regole dell'API), poi salva sull'ultima. La copia del browser protegge solo ciò che
  non è ancora nel registro. Da solo, tutto come prima.
