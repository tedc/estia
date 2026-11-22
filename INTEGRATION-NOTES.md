# Note per l'integrazione: ramo lane/drawer

Due schede: **TOOL-48**, il cassetto del docente, e **LEZ-6**, il genere `lesson_deck` (senza migrazioni).
TOOL-48 ha le migrazioni **0313** e **0314** (dopo la 0312 di `main`),
con le istantanee `packages/db/drizzle/meta/0313_snapshot.json`, `packages/db/drizzle/meta/0314_snapshot.json` e le righe del `_journal.json`
(`when` 1795300008000 e 1795300009000, sulla serie di quelle rinumerate). Da applicare al database di
sviluppo dopo l'unione.

## TOOL-48: il cassetto del docente (prove, lezioni, appunti, mappe), con versioni e ritiro

**Che cosa.** Tre tabelle con `school_id` e RLS: `drawer_items` (`dwi`: genere, titolo, cartella, classe e anno
di corso facoltativi, argomenti, modello), `drawer_versions` (`dwv`: solo in aggiunta, contenuto JSON del file
dello strumento con `content_version`, impronta `sha256` del server, autore e data) e `drawer_given_papers`
(`dwg`: la versione data come prova di una verifica in agenda, PRV-1). Genere: enumerato `drawer_genre`
solo in aggiunta, `test_paper`, `lesson_deck`, `note`, `concept_map` (i giochi no: messi da parte). Solo
`test_paper` ha lo zod del contenuto; gli altri generi rispondono `drawer_genre_not_ready` finché le loro
schede (LEZ-6, TOOL-56, LEZ-40) non aggiungono lo schema in `DRAWER_CONTENT_SCHEMAS`.

**Chi vede.** Solo l'autore. Oltre alla policy della scuola, una **seconda policy RLS restrittiva** su
`current_setting('app.user_id')` (migrazione 0314): il servizio chiama `asDrawerOwner(tx, userId)`
(`packages/db/src/drawer-owner.ts`) all'inizio di ogni transazione; senza, il cassetto è vuoto. Versioni e
prove date sono filtrate con un `EXISTS` sull'elemento. Le rotte sono solo per chi ha `teaching`
(`drawer_teachers_only` per presidenza, segreteria, famiglie, studenti); l'elemento di un collega risponde
404 come uno inesistente.

**API** (`apps/api/src/drawer/`): `GET/POST drawer/items`, `GET drawer/items/:id`,
`GET drawer/items/:id/versions/latest|:n`, `POST drawer/items/:id/versions` (`basedOn`; conflitto 409
`drawer_version_conflict`, niente sovrascrittura; lo stesso contenuto dell'ultima non fa versione,
`sameAsPrevious`), `POST …/describe`, `POST …/duplicate` (seme nuovo, elaborati tolti), `POST …/withdraw`
(`givenPapersAcknowledged` se una versione è stata data: `drawer_item_given`), `POST
…/versions/:n/assessment-paper` (`{ assessmentId }`: crea l'allegato `assessment` della verifica con le regole
di `requireOwnerAccess`/`paperAccess`, senza elaborati e senza `drawer`, passato dall'antivirus, e la riga di
`drawer_given_papers`). Ogni scrittura in `audit_log` (`drawer.create`, `drawer.version`, `drawer.describe`,
`drawer.duplicate`, `drawer.withdraw`, `drawer.give_paper`) con impronta e numeri, mai il contenuto.

**Il file di «Verifica».** Versione **3** (`ASSESSMENT_FILE` in `packages/test-paper/src/model.ts`, usato da
`apps/verifica/src/work.ts`): il lavoro porta `drawer: { itemId, basedOn } | null`, come `deckId`/`basedOn` di
LEZ-27, così un file salvato fuori torna al suo elemento. `migrateWork` 2 → 3 aggiunge `drawer: null`;
`parseDrawerOrigin` in `parse.ts`, `reseedPaper` in `model.ts`.

**File.** `packages/domain/src/drawer.ts` (+ test), `packages/domain/src/ids.ts`, `packages/domain/src/vocabulary.ts`
(`DRAWER_GENRES`), `packages/domain/src/index.ts`; `packages/contracts/src/drawer.ts`, `common.ts`, `index.ts`;
`packages/db/src/schema/drawer.ts`, `packages/db/src/schema/enums.ts`, `packages/db/src/schema/index.ts`, `packages/db/src/drawer-owner.ts`,
`packages/db/src/index.ts`, `packages/db/drizzle/0313_tool_48_drawer.sql`, `0314_tool_48_drawer_rls.sql`,
`meta/`, `packages/db/src/rls.test.ts`; `packages/test-paper/src/model.ts`, `parse.ts`, `drawer.test.ts`;
`apps/verifica/src/work.ts`, `tool.test.tsx`, `apps/verifica/AGENTS.md`; `apps/api/src/drawer/`,
`apps/api/src/app.module.ts`, `apps/api/src/common/vocabulary.test.ts`; `packages/client/src/paths.ts`
(rigenerato); `docs/data-model.md`, `docs/api.md`. Nessun pacchetto nuovo (niente da registrare in
`.dependency-cruiser.cjs`); l'API non importa `packages/test-paper` (resterebbe fuori dall'immagine Docker):
lo zod di `test_paper` sta in `packages/contracts`.

**Test.** dominio +10 (`drawer.test.ts`); test-paper +3; verifica +2 (17 in tutto); db: 5 casi RLS nuovi in
`rls.test.ts` (334 test del pacchetto); API: `drawer.e2e.test.ts` 10 casi (crea, versione nuova e conflitto,
apri l'ultima o una precedente, descrizione, duplica con seme nuovo, elenco con ricerca/genere/cartella/
classe/modello/pagine, chi legge, prova di una verifica, ritiro con motivo e `audit_log`) e la coppia
`DRAWER_GENRES` nel test del vocabolario. Check: vedi il riassunto del ramo.

**Riga per `docs/devlog.md`.**
TOOL-48: il cassetto del docente (migrazioni 0313-0314): `drawer_items`, `drawer_versions` solo in aggiunta,
`drawer_given_papers`; genere solo in aggiunta (`test_paper`, `lesson_deck`, `note`, `concept_map`), letto solo
dall'autore con una seconda policy RLS restrittiva su `app.user_id`; API /drawer/items con ricerca, cartelle,
pagine, conflitto 409 `drawer_version_conflict`, duplica con seme nuovo, ritiro con motivo, prova di una verifica
(PRV-1) che ricorda la versione; file di «Verifica» versione 3 con `drawer`. Restano TOOL-49 (lo strumento sul
cassetto), lo zod dei generi `lesson_deck`/`note`/`concept_map` con le loro schede, l'accesso degli strumenti
collegati (scope) e la condivisione con i colleghi (LEZ-29).

**Righe di `docs/gaps.md`.** Chiudere TOOL-48 (in «Chiuse» con la data 22/11/2026). Da aggiungere se
l'integratore lo ritiene: uno scope `drawer.read`/`drawer.write` in `SCOPE_CAPABILITY` per «Verifica» da sola
collegata (TOOL-49 lo usa dentro il registro con la sessione, ma il modo da solo collegato non ha ancora
accesso al cassetto).

**Testo per `docs/decisions.md`.**

> ## 2026-11-22 — Il cassetto del docente: letto solo dall'autore anche nel database (TOOL-48)
>
> **Decisione.** Il cassetto (decisione «Il cassetto del docente» del 21/11) ha, oltre alla policy della
> scuola, una policy RLS **restrittiva** sull'utente della transazione (`app.user_id`, impostato da
> `asDrawerOwner()` del servizio): un docente non legge il cassetto di un collega neppure se una query
> dimentica il filtro. Senza l'utente il cassetto è vuoto. Le rotte sono solo per chi insegna (`teaching`);
> l'elemento di un collega risponde come uno inesistente (404). Un salvataggio su una versione vecchia è
> rifiutato con `409 drawer_version_conflict` (niente sovrascrittura, l'unione la fa il client, come
> LEZ-27); lo stesso contenuto dell'ultima versione non fa una versione nuova (impronta del server su JSON
> canonico). Data come prova di una verifica (PRV-1), una versione diventa un allegato della verifica
> **senza gli elaborati corretti e senza l'id del cassetto**: dopo il rilascio la classe legge la prova,
> non il lavoro di correzione del docente. Il file di «Verifica» passa alla versione 3 con
> `drawer: { itemId, basedOn }`. I generi senza schema (`lesson_deck`, `note`, `concept_map`) esistono
> nell'enumerato ma non si salvano finché la loro scheda non porta lo zod.
>
> **Perché.** Una prova prima di essere data non deve uscire (PRV-1); la regola d'oro 1 vale anche fra
> colleghi della stessa scuola. Il controllo nell'API da solo dipende da ogni query scritta bene.
>
> **Alternative scartate.** Filtrare solo nell'API (una query sbagliata mostra il cassetto di un collega);
> cambiare `withTenant()` per tutti i moduli (ridisegno non chiesto); un `PATCH` (il registro usa `POST` per
> le azioni); importare `packages/test-paper` nell'API (resterebbe fuori dall'immagine Docker dell'API).
>
> **Da decidere con l'umano.** Gli elaborati anonimi («Elaborato 3») restano nelle versioni del cassetto
> come nel file di «Verifica»: tenerli o toglierli al salvataggio (TOOL-57 tocca il confine).

## LEZ-6: il genere `lesson_deck` nel cassetto del docente

**Dipende da LEZ-1 e LEZ-4, che su questo ramo non ci sono** (LEZ-1 è in costruzione su lane/lezioni, LEZ-4
non è ancora cominciata). Due sostituti dichiarati, da allineare all'unione:

1. **Lo zod.** `LessonDeckFileSchema` in `packages/contracts/src/drawer.ts` è **minimo**: `format: 1`,
   `deckId` e `basedOn` facoltativi, `title`, slide con `id` (`^[A-Za-z0-9_-]{1,40}$`) unico, immagini con
   `source`, `ref`, `pickedBy`; il resto passa com'è (`looseObject`). L'integratore mette `LessonDeckSchema` di
   LEZ-1 (packages/contracts/src/lesson-deck.ts, da lane/lezioni) in `DRAWER_CONTENT_SCHEMAS.lesson_deck` e lascia
   `LessonDeckFileSchema` come suo alias (lo usano `UploadLessonDeckSchema` e la rotta del file). Attenzione: il
   cassetto salva il contenuto **inviato**, non quello passato da zod; con lo schema di LEZ-1, che riempie i
   valori iniziali e toglie le chiavi sconosciute, conviene salvare `parsed.data` (in `checkContent` di
   `apps/api/src/drawer/drawer.service.ts`). L'impronta non cambia: la forma canonica toglie già i valori vuoti.
2. **La forma canonica e l'unione.** `apps/api/src/lesson-decks/deck-merge.ts` fa `canonicalDeck` e
   `mergeDecks(base, mine, theirs)` con le regole di LEZ-4 (chiavi in ordine, via `null`, `''`, `false`,
   elenchi vuoti, `\r\n` in `\n`; unione per id di slide e campo per campo; slide aggiunte dopo quella che
   seguivano, tolte se l'altra parte non le ha cambiate; un nuovo ordine di una parte vince, due ordini diversi
   sono un conflitto `order`; un'immagine `pickedBy: 'teacher'` non cade mai: se il risultato la perde è un
   conflitto `images`, se una slide tolta la contiene è un conflitto `slide`). Con LEZ-4 si importano le due
   funzioni da `@registro/lesson-deck` in `apps/api/src/lesson-decks/lesson-deck-genre.ts`, si cancella
   `deck-merge.ts` e i suoi 14 casi passano al pacchetto (o si tengono come controllo). L'API userebbe allora
   packages/lesson-deck: va aggiunto alle dipendenze di `apps/api/package.json` e alla build di
   `docker/api/Dockerfile` (lane/lezioni copia già il suo `package.json` nell'immagine), e la regola dei livelli
   deve permettere `apps/api` → `lesson-deck`. Se LEZ-4 sceglie un'altra forma dei conflitti (per esempio con
   le scelte «mio / l'altro / tutti e due»), cambia solo `DrawerMergeConflictSchema` (si aggiungono campi).

**Che cosa.** Niente migrazione: `lesson_deck` era già nell'enumerato `drawer_genre` di 0313.
- Il contenuto si valida con `LessonDeckFileSchema`; la versione tiene la presentazione **senza** `deckId` e
  `basedOn` (dicono da dove viene un file, non sono contenuto); `content_version` è `format`.
- Impronta del server: sha256 (`node:crypto`) del JSON della forma canonica; un test la confronta con
  WebCrypto sullo stesso testo (`lesson-deck-genre.test.ts`). Contenuto identico all'ultima versione:
  nessuna versione, `sameAsPrevious`; identico a una precedente: `identicalTo: n`.
- Il cassetto ha **agganci per genere** (`apps/api/src/drawer/genre-hooks.ts`: `store`, `fingerprint`,
  `contentVersion`, `merge` facoltativo); `GENRE_HOOKS` in `drawer.service.ts` registra quelli di
  `lesson_deck` (`LESSON_DECK_HOOKS`). Gli altri generi restano come in TOOL-48.
- `POST drawer/items/:id/versions` su un `basedOn` vecchio: per `lesson_deck` prova l'unione con la versione
  di partenza e l'ultima; senza conflitti salva l'unione (`mergedWith: n`, anche in `audit_log`), con conflitti
  409 `drawer_version_conflict` con `latest` e `conflicts: [{ slideId, field }]` (`DrawerVersionConflictSchema`).
  `ApiError` accetta campi documentati in più accanto a `code` e `message` (`apps/api/src/common/api-errors.ts`).
- Modulo nuovo `apps/api/src/lesson-decks/` (registrato in `apps/api/src/app.module.ts`): `POST lesson-decks/upload`
  (con `deckId` e `basedOn` la versione successiva con la stessa unione, `via: 'upload'` in `audit_log`; senza,
  un elemento nuovo; un `deckId` senza `basedOn` è `lesson_deck_based_on_missing`; un elemento che non è una
  presentazione `lesson_deck_not_a_deck`; la presentazione di un collega 404) e `GET lesson-decks/:id/file?version=`
  (il file con `deckId` e `basedOn`). Chi carica è l'autore della versione.
- Nessun prefisso nuovo degli id: `dwi`, `dwv` dell'archivio.

**File.** `apps/api/src/lesson-decks/` (`deck-merge.ts` e test, `lesson-deck-genre.ts` e test,
`lesson-decks.service.ts`, `lesson-decks.controller.ts`, `lesson-decks.e2e.test.ts`);
`apps/api/src/drawer/genre-hooks.ts`, `apps/api/src/drawer/drawer.service.ts`, `apps/api/src/drawer/drawer.e2e.test.ts` (il
genere «non pronto» ora è `note`); `apps/api/src/common/api-errors.ts`; `apps/api/src/app.module.ts`;
`packages/contracts/src/drawer.ts`; `packages/db/src/rls.test.ts`; `packages/client/src/paths.ts` (rigenerato);
`docs/api.md`, `docs/data-model.md`.

**Test.** `deck-merge.test.ts` 14 (forma canonica; slide diverse; campi diversi della stessa slide; stesso
campo è conflitto; stessa modifica dalle due parti; immagine del docente tenuta e tolta; slide aggiunte, tolte,
tolta e cambiata, tolta con l'immagine del docente; ordine nuovo e due ordini); `lesson-deck-genre.test.ts` 4
(impronta uguale a WebCrypto, provenienza e valori vuoti fuori, unione, zod minimo); `lesson-decks.e2e.test.ts`
9 (crea con l'impronta, contenuti non validi, identico, versione nuova e unione da sola con `audit_log`,
conflitto vero con i campi e niente salvato, immagine del docente, file scaricato e ricaricato con `deckId` e
`basedOn` unito con la versione nel frattempo, ritorno a un contenuto precedente, file senza `deckId`, file di
un collega, famiglie); `rls.test.ts` +1 (una presentazione resta al suo docente, versioni solo in aggiunta).

**Riga per `docs/devlog.md`.**
LEZ-6: il genere `lesson_deck` nel cassetto del docente, senza migrazioni: contenuto validato (zod minimo, da
allineare a LEZ-1), impronta del server sulla forma canonica uguale a quella del browser, salvataggio su una
versione vecchia unito per slide da solo (`mergedWith`) o 409 `drawer_version_conflict` con i campi da
scegliere, immagini scelte dal docente mai perse, `POST lesson-decks/upload` e `GET lesson-decks/:id/file` con
`deckId` e `basedOn`; agganci per genere nel cassetto. Restano: sostituire `deck-merge.ts` con LEZ-4 e lo zod
minimo con quello di LEZ-1; le scelte «mio / l'altro / tutti e due nella regia» nell'interfaccia (apps/lezioni).

**Righe di `docs/gaps.md`.** Chiudere LEZ-6 (22/11/2026), con la nota «forma canonica e unione provvisorie
in `apps/api/src/lesson-decks/deck-merge.ts` fino a LEZ-4». Se LEZ-4 è ancora aperta, aggiungere alla sua scheda:
«sostituisce `deck-merge.ts` dell'API».

**Testo per `docs/decisions.md`.**

> ## 2026-11-22 — Le presentazioni nel cassetto: agganci per genere e unione sul server (LEZ-6)
>
> **Decisione.** Il cassetto di TOOL-48 resta uno: un genere può aggiungere agganci (che cosa si salva,
> l'impronta, la versione del formato, l'unione). Per `lesson_deck` la versione tiene la presentazione senza
> `deckId` e `basedOn`, l'impronta è lo sha256 della forma canonica di LEZ-4, e un salvataggio o un file
> partito da una versione vecchia si unisce **sul server** per slide e campo: senza conflitti si salva l'unione
> e lo si dice (`mergedWith`), con conflitti il codice stabile `drawer_version_conflict` porta l'elenco dei
> campi (`conflicts`). Un'immagine scelta dal docente non si perde mai in un'unione: toglierla è un conflitto.
>
> **Perché.** I file arrivano anche da agenti e dal lavoro fuori linea: in arthistory un conflitto si
> risolveva solo forzando e il 21/09 un'immagine scelta in linea è andata persa. Unire sul server dà lo stesso
> risultato a ogni client e lascia al docente solo le scelte vere.
>
> **Alternative scartate.** Tabelle proprie delle presentazioni (decisione del 21/11: un solo cassetto);
> unire solo nel client (ogni client dovrebbe rifarlo, e un file caricato non ha un client); un codice di errore
> nuovo per il conflitto con campi (il codice dell'archivio resta, i campi si aggiungono).
