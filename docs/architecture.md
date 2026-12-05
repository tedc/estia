# Architettura

> Stato: base del monorepo (ottobre 2026). Le parti segnate *(previsto)* non esistono ancora:
> sono in `docs/roadmap.md` e `docs/gaps.md`.

## Il quadro

Il minisito pubblico in `site/` è separato dalla webapp: Jekyll genera HTML statico da layout,
include e pagine con front matter; CSS/SVG e JavaScript progressivo restano locali. Ruby e Bundler
servono solo alla generazione, senza accesso ai dati o dipendenze applicative. GitHub Pages pubblica
solo `site/_site/`, non i sorgenti. Non è un pacchetto del monorepo.
Guida e perimetro: `docs/site.md`.

```text
 browser / PWA      app iOS·Android     integrazioni      agenti AI
 (apps/web)         (previsto,          (previsto:        (previsto:
                     Capacitor)          Classroom,        server MCP)
                                         Teams, LTI)
      │                  │                   │                 │
      └──────────────────┴─────── HTTPS ─────┴─────────────────┘
                                   │
                         apps/api  (NestJS su Fastify)
                         un'unica API REST + OpenAPI
                                   │
                ┌──────────────────┼───────────────────┐
         packages/domain    packages/contracts    packages/db
         regole pure        schemi zod            Drizzle, withTenant()
                                                       │
                                                  PostgreSQL 18
                                                  con Row-Level Security
```

Un solo punto d'ingresso per tutti: l'API. La webapp non ha accessi privilegiati e un agente AI
non ha scorciatoie. Così ogni regola, ogni permesso e ogni riga di audit valgono per chiunque.

## Livelli

| Livello | Pacchetto              | Può dipendere da                           | Contiene                                 |
|---------|------------------------|--------------------------------------------|------------------------------------------|
| L0      | `packages/domain`      | solo built-in di Node                      | regole del registro: voti, medie, id     |
| L0      | `packages/contracts`   | solo `zod`                                 | forma di richieste e risposte dell'API   |
| L0      | `packages/client`      | solo built-in (`fetch`)                    | client TypeScript generato dall'OpenAPI  |
| L0      | `packages/test-paper`  | niente (gira nel browser)                  | regole di una prova: punti, voto, fila B |
| L0      | `packages/lesson-deck` | niente (gira nel browser)                  | «Lezioni»: file, controlli, unione       |
| L1      | `packages/db`          | `domain`                                   | schema, migrazioni, RLS, `withTenant()`  |
| L1      | `packages/ui`          | solo React e React Aria                    | controlli e blocchi accessibili comuni   |
| L1      | `packages/tool-kit`    | `ui`, `client`, `contracts`                | collegamento, salvataggio, cornice tool  |
| L2      | `apps/api`             | `domain`, `contracts`, `db`, `lesson-deck` | endpoint, autenticazione, casi d'uso     |
| L2      | `apps/web`             | `contracts`, `ui`                          | interfaccia; legge e scrive solo via API |
| L2      | `apps/verifica`        | `tool-kit`, `test-paper`, `client`         | compositore e correttore, sito statico   |
| L2      | `apps/supplenze`       | `contracts`, `ui`, `tool-kit`              | strumento a sé, sito statico             |
| L2      | `apps/orario`          | `contracts`, `ui`, `tool-kit`              | strumento a sé, sito statico             |
| L2      | `apps/lezioni`         | `lesson-deck`, `ui`, `tool-kit`            | «Lezioni»: check-deck, tela, Regia       |

`pnpm layers` fa fallire la CI se una dipendenza viola la tabella (`.dependency-cruiser.cjs`).
Gli strumenti possono usare anche `domain` per le regole che girano nel browser, mai `db`, mai
`apps/api` o `apps/web`, mai un altro strumento (regole `tools-only-through-api` e
`tools-stand-apart`).

**Perché `domain` è puro.** Le regole del registro (come si legge «6½», come si calcola una
media ponderata, quando un'assenza conta per la validità dell'anno) sono la parte che deve
essere giusta per legge. Senza framework né database si testano in millisecondi e si possono
riusare ovunque: API, worker, futuri strumenti per i docenti.

**Perché `contracts` è separato.** Gli schemi zod servono all'API per validare, alla webapp per
leggere le risposte, e generano l'OpenAPI (`z.toJSONSchema(…, { target: 'openapi-3.0' })`,
`apps/api/src/common/openapi-schema.ts`) da cui chi sviluppa su di noi genera i client; il
nostro è `packages/client` (`docs/api.md` › Client TypeScript).

## Autenticazione

Password, SPID e CIE, con i metodi ammessi per ruolo (`docs/auth.md`). Tre ruoli di database:

| Ruolo           | Usato da                      | Vede                                               |
|-----------------|-------------------------------|----------------------------------------------------|
| `registro`      | migrazioni                    | tutto; proprietario dello schema                   |
| `registro_app`  | API, dati delle scuole        | solo la scuola impostata da `withTenant()`         |
| `registro_auth` | API, solo il login            | `users` e tabelle `auth_*`; nessun dato scolastico |

Il login avviene prima di sapere la scuola; per questo ha un ruolo suo. Dopo il login,
`SchoolContextGuard` lega ogni richiesta a una scuola (header `X-School-Id`) e ai ruoli che la
persona può esercitare con il metodo con cui è entrata.

## Multi-tenant: una scuola non vede mai un'altra

Ogni riga con dati di una scuola porta `school_id`. L'isolamento non dipende dal fatto che il
codice si ricordi un `WHERE`: lo impone Postgres.

1. Due ruoli (`docker/postgres-init/01-roles.sql`): `registro` possiede lo schema e lancia le
   migrazioni; `registro_app` è quello con cui si collega l'API. Non possiede le tabelle e non
   ha `BYPASSRLS`, quindi le policy si applicano sempre.
2. `withTenant(db, schoolId, work)` apre una transazione e imposta
   `set_config('app.school_id', …, true)`: locale alla transazione, non sopravvive nel pool.
3. Le policy (`packages/db/drizzle/0001_rls.sql`) confrontano `school_id` con quel valore.
   Fuori da `withTenant()` il valore è `NULL` e non corrisponde a nessuna riga: dimenticarsene
   mostra **niente**, non **tutto**.
4. Le chiavi esterne includono la scuola (`sameSchool()`): una riga può puntare solo a righe
   della propria scuola, perché le chiavi esterne normali aggirano la RLS.
5. `packages/db/src/rls.test.ts` e `packages/db/src/core-model.test.ts` lo dimostrano contro un
   Postgres vero, e falliscono se una tabella nuova nasce senza RLS.

## Gli atti del registro

Voti, eventi di presenza, giustificazioni, lezioni, firme e note hanno valore di atto: per
`registro_app` esistono solo `INSERT`, `SELECT` e l'`UPDATE` delle colonne di annullamento.
Il trigger `registro_guard_cancellation` (`packages/db/drizzle/0003_core_rls.sql`) impone che
l'annullamento avvenga una volta, con autore e motivo, e non si possa revocare.

Una scuola che installa il registro in proprio usa lo stesso codice con una sola scuola.

## Audit

`audit_log` registra chi (`actorId`), che tipo di attore (`human`, `agent`, `system`), cosa
(`action`), su cosa (`targetId`) e quando. Per `registro_app` è solo `INSERT` e `SELECT`: senza
permessi di modifica o cancellazione. Serve alla ISO 27001 (A.8.15, registrazione degli eventi)
e all'AI Act (tracciabilità delle azioni assistite).

## Identificativi

Gli id pubblici hanno un prefisso che dice l'entità (`sch_`, `stu_`, `grd_`, …) seguito da 20
caratteri Crockford base32 casuali (`packages/domain/src/ids.ts`). Si leggono nei log, non si
scambiano tra entità, non rivelano quanti record esistono. I prefissi fanno parte dell'API.

## Flusso di una richiesta della scuola

1. Fastify riceve la richiesta; Nest la instrada al controller dell'area.
2. `SchoolContextGuard` controlla sessione, scuola (`X-School-Id`) e ruoli effettivi; il
   controller valida corpo e parametri con gli schemi di `contracts` e `ZodValidationPipe`.
3. Il servizio controlla l'accesso al caso d'uso e all'atto. `SchoolActions.read()` o `.write()`
   aprono `withTenant()`; query e controlli sui dati avvengono dentro quella transazione.
4. Le regole pure di `domain` ricevono dati e scelte della scuola. Per una scrittura,
   `SchoolActions.write()` salva risultato e riga di audit insieme; si usa anche per le letture
   che devono essere registrate, come i resoconti di connessione.
5. Il controller restituisce la forma di `contracts`, descritta nell'OpenAPI; la webapp usa
   l'API, mai il database. `GET /health` resta una verifica separata della connessione.

## Evidenze delle videoconferenze degli organi

Il collegamento HTTPS facoltativo `body_meetings.online_url` si fissa alla convocazione e si
legge con i permessi della seduta; aprirlo non registra una presenza. L'acquisizione dei report
Meet/Teams è manuale, senza OAuth né accesso alle API dei fornitori:

```text
organizzatore → export CSV → webapp: decodifica UTF-8 o UTF-16 con BOM + mapping
    → API meeting-connections → parsing e confronto nel dominio
    → anteprima → conferma dell'occorrenza → resoconto e righe normalizzate con RLS + audit
```

`packages/domain/src/meeting-connections.ts` interpreta la tabella e abbina solo email esatte;
`apps/api/src/meeting-connections/` applica accesso alla seduta e gestione delle presenze. Nel
database (`packages/db/src/schema/meeting-connections.ts`, migrazioni 0281-0283) resoconti e righe
sono evidenze separate dall'appello: nessuna scrittura su presenze, quorum, firme o verbali.
Il CSV grezzo non resta; restano SHA-256 del testo ricevuto, mapping, abbinamenti e stati del
confronto immutabili all'importazione (`comparison_snapshot`: solo `attendanceId` e `connection`,
anche per ambigui e senza account). La lettura aggiorna soltanto `present` e `source` dall'appello
attuale, senza consultare email correnti o riabbinare gli account. Solo chi
gestisce le presenze legge i report, con i vincoli aggiuntivi del GLO e audit delle letture.
Guida operativa, API e limiti delle evidenze: `docs/meeting-connections.md`.

I connettori automatici restano un TODO differito (`docs/tasks/FUP-77.md`, scelta del 10/11):
il progetto non e vincolato a Meet/Teams o a un singolo istituto. Eventuali connettori per altri
fornitori riutilizzeranno il confronto comune, con configurazione per scuola; oggi non sono
implementati. Un ambiente scolastico autorizzato serve alla verifica dal vivo, non ai test simulati.

## Strumenti separati

Verifica, supplenze e orario sono **app di questo repository**, una per strumento: `apps/verifica`,
`apps/supplenze`, `apps/orario` (scelta dell'umano del 19/11: codice nuovo, l'aspetto e i gesti dei
vecchi `~/Sites/verifiche` e `teachers-table`, che non si usano né si copiano). TOOL-0 ne ha
fatto il modello; sono complete tutte e tre: «Verifica» (TOOL-4), «Supplenze» (TOOL-2: da sola
con `coverDay()` del dominio sui file della scuola, collegata con `GET /client/cover`) e «Orario»
(TOOL-1).

```text
 apps/verifica · apps/supplenze · apps/orario · apps/lezioni   (Next.js, `output: 'export'`)
      │  pagine: lo strumento, /aiuto/, /privacy/, /collegato/ (ritorno dal registro)
      │
 packages/tool-kit   collegamento (OAuth 2 + PKCE dal browser, token solo nella scheda,
      │              «Scollega»), salvataggio (browser, file JSON con versione, Google Drive
      │              `drive.file`), avviso «modifiche non salvate», cornice, aiuto e privacy
 packages/ui         controlli accessibili (React Aria) e blocchi, gli stessi della web
      │
      └── HTTPS ── apps/api: solo `/oauth/token` e `/client/…` (Bearer), come ogni client
```

- **Da solo** ogni strumento salva nel browser a ogni modifica, su file (`estia-tool`, con
  `tool` e `version`: un file vecchio si apre migrato, uno di un altro strumento è rifiutato) e,
  se chi lo pubblica ha un client id Google, nel Drive del docente con il permesso `drive.file`.
  Nessun account e nessun database nostro.
- **Collegato al registro** (PRV-2, `apps/api/src/client-access/`): «Collega il registro» porta
  alla pagina `/collega` della web con codice e PKCE; il ritorno è `/collegato/`, che scambia il
  codice e torna solo a una pagina dello strumento (`safeReturnPath`). Il token resta nella
  scheda (`sessionStorage`); `GET /client/me` dice per chi lavora, `POST /client/disconnect`
  chiude l'accesso. Ogni strumento chiede solo i suoi permessi (`TOOL_SCOPES` in
  `packages/domain/src/client-access.ts`), e la presidenza lo registra con il suo indirizzo di
  ritorno in Parametri › Strumenti della scuola.
- **«Orario»** (TOOL-1) usa il motore del registro da `packages/domain`: `solveTimetable` in un
  worker del browser (con tempo massimo), `swapHours` per le modifiche a mano, il lavoro con i
  nomi e i fogli in `timetable-workbook.ts`. Collegato, la segreteria (`register.admin`, non il
  docente: `SCOPE_CAPABILITY`) legge `GET /client/timetable/planning` e manda l'orario con
  `POST /client/timetable/drafts`: il registro lo ricontrolla con i suoi dati e lo tiene come bozza
  (`timetable_drafts`), che solo la presidenza pubblica.
- **Dentro il registro** (TOOL-3) gli strumenti useranno la sessione di chi è entrato
  (`sessionClient` di `packages/tool-kit`), senza OAuth. «Verifica» è pronta: con
  `NEXT_PUBLIC_REGISTER_SESSION_API_URL` legge agenda, classe e scala con le rotte del registro e
  scrive i voti con `POST /grades` dopo la conferma del docente (`apps/verifica/src/register-gateway.ts`).
- **«Verifica»** (TOOL-4): le regole della prova (esercizi, punti, voto dalle fasce o dalla linea,
  fila B, versione semplificata, correzione, formule) stanno in `packages/test-paper`, puro, che
  potrà usare anche il registro; l'app disegna il foglio come si stampa e manda i voti proposti
  con `POST /client/assessments/:id/grade-proposals`, con la scala della scuola da `GET /client/grading`.
- **«Lezioni»** (LEZ-1 … LEZ-5, piano `docs/plans/2026-11-21-lezioni.md`): le regole di una
  presentazione a slide (modello, file v1 con `migrate`, proiezione senza note per muro, studenti e famiglie;
  i controlli come dati, consigli con codici stabili, con i preset `generic` e `storia-arte` e i tre strati
  preset, scuola e docente uniti da `resolveRules`; forma canonica, differenze e unione per id di slide; i
  messaggi fra Regia e proiezione con un riduttore puro, la Regia unica fonte di verità) stanno in `packages/lesson-deck`, puro come
  `packages/test-paper` (regola `lesson-deck-is-pure`;
  `packages/domain` non lo importa). Lo zod del contenuto, che il cassetto del docente (TOOL-48) usa per il
  genere `lesson_deck`, e `ProjectedDeckSchema` (stretto, senza campi delle note) sono in
  `packages/contracts/src/lesson-deck.ts`; il formato del file è scritto in `docs/formats/lezioni.md`.
  `apps/lezioni` ha il controllo da riga di comando `check-deck` (LEZ-14: ERRORE ed AVVISO con la riga del
  file, esce con 1 solo sugli errori), il cancello dei comandi `lezione-scrivi` e `lezione-valida` di
  `.opencode/commands/`, e (LEZ-8) è un sito statico sul modello di `apps/orario`: la tela fissa 1280×720
  scalata con una trasformazione (muro e miniatura sono la stessa), l'adattamento che non scende sotto il
  minimo e segna «troppo lunga», i temi Lavagna, Chiara e Alto contrasto misurati da un test, la pagina
  `/proiezione/` che riceve dalla Regia solo la proiezione per il muro (`wallDeck`, senza i campi della scheda
  non proiettati) e lo stato, con un `BroadcastChannel`, e chiede senza decidere; la risposta di una pausa
  solo quando la Regia la svela. La Regia (`/regia/`, LEZ-9 e LEZ-10) è lo schermo del docente: «Sul muro
  adesso» e «Poi», i riquadri del gobbo nell'ordine di arthistory, i tempi con lo sforamento scritto, Nero, Solo
  slide, A−/A+ per aula, i tasti solo col fuoco e spegnibili; manda al muro la proiezione e lo stato. L'editor
  (`/scrivi/`, LEZ-11) scrive una slide per volta dentro `ToolWorkspace` (copia nel browser a ogni modifica,
  file e Drive nella busta `estia-tool` dello strumento `lessons`), con «Da sistemare» da `checkDeck` (ogni
  voce porta al suo campo), la barra del tempo e la striscia del ritmo; «Prova in Regia» apre la Regia sulla
  copia del browser (`?d=scrivi`). La Stampa (`/stampa/`, LEZ-13) fa dispensa (testo di studio, scheda e
  immagini per gli studenti delle slide scelte nell'indirizzo, `?s=0&s=3`, crediti in fondo, mai le note),
  scaletta e foglio delle risposte, scelti e numerati da `packages/lesson-deck/src/print.ts` (`handout`,
  `outline`, `answerSheet`, `pauseNumbers`: gli stessi numeri della Regia). Dentro il registro (LEZ-7, con la
  sessione, `NEXT_PUBLIC_REGISTER_SESSION_API_URL`) «Scrivi» apre su «Le tue lezioni» del cassetto del docente
  (genere `lesson_deck`, LEZ-6): ogni «Salva» è una versione, una versione salvata nel frattempo si unisce per
  slide nell'API con `mergeDecks` del pacchetto (che l'API richiede compilato in CommonJS, `dist/`), e lo
  stesso campo cambiato dalle due parti si sceglie campo per campo nella pagina con le stesse regole.
- **Configurazione per pubblicazione**, letta alla build e validata (`parseToolConfig`,
  `.env.example` di ogni strumento): registro (tre valori o nessuno), client id Google, percorso
  di pubblicazione (GitHub Pages di un progetto). Un valore sbagliato ferma la build.
- **Stile**: `packages/ui` dà controlli e blocchi con le variabili del tema
  (`packages/ui/src/styles/tokens.css`); ogni strumento mette le sue in `apps/orario/src/app/theme.css` (e così via), la
  web le sue in `apps/web/src/app/globals.css`. L'ordine dei fogli è la cascata: tema e base
  dell'app, `controls.css`, `blocks.css`, poi le schermate.

Piano e schede (TOOL-0…TOOL-4): `docs/plans/2026-11-18-strumenti-separati.md`; ricetta per uno
strumento nuovo: `.opencode/commands/nuovo-strumento.md`.

## Previsto

| Parte                  | Scelta                                       | Quando           |
|------------------------|----------------------------------------------|------------------|
| Job in background      | pg-boss (coda su Postgres, nessun Redis)     | quando serve     |
| File (allegati)        | fatto: driver locale e S3 firmato SigV4 (`apps/api/src/storage/storage.ts`); fornitore in UE da scegliere | 21/10/2026 |
| App mobile             | Capacitor attorno alla PWA, notifiche native | dopo il core web |
| Agenti AI              | server MCP sopra l'API, permessi per ruolo   | fase 3           |

Le motivazioni sono in `docs/decisions.md`.

## Worker delle notifiche

`apps/api/src/worker.ts` è un secondo avvio dell'API: consegna `notification_outbox` scuola per scuola
dentro `withTenant()`, con `FOR UPDATE SKIP LOCKED` (`apps/api/src/worker/deliver.ts`). Decisione in
`docs/decisions.md` (21/10). Il canale push (NOT-3) è Web Push senza dipendenze
(`apps/api/src/worker/web-push.ts`: cifratura RFC 8291, VAPID RFC 8292) verso i browser di
`push_subscriptions` (`apps/api/src/worker/push.ts`); la webapp registra `apps/web/public/sw.js`, che
mostra solo il testo della notifica.
