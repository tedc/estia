# Note per l'integrazione: ramo lane/drawer

Una scheda: **TOOL-48**, il cassetto del docente. Migrazioni **0313** e **0314** (dopo la 0312 di `main`),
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
