# Architettura

> Stato: base del monorepo (ottobre 2026). Le parti segnate *(previsto)* non esistono ancora:
> sono in `docs/roadmap.md` e `docs/gaps.md`.

## Il quadro

Il minisito pubblico in `site/` è separato dalla webapp: HTML/CSS/SVG statici, senza accesso
ai dati o dipendenze applicative, pubblicati con GitHub Pages. Non è un pacchetto del monorepo.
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

| Livello | Pacchetto            | Può dipendere da                     | Contiene                                   |
|---------|----------------------|--------------------------------------|--------------------------------------------|
| L0      | `packages/domain`    | solo built-in di Node                | regole del registro: voti, medie, id       |
| L0      | `packages/contracts` | solo `zod`                           | forma di richieste e risposte dell'API     |
| L0      | `packages/client`    | solo built-in (`fetch`)              | client TypeScript generato dall'OpenAPI    |
| L1      | `packages/db`        | `domain`                             | schema, migrazioni, RLS, `withTenant()`    |
| L2      | `apps/api`           | `domain`, `contracts`, `db`          | endpoint, autenticazione, casi d'uso       |
| L2      | `apps/web`           | `contracts`                          | interfaccia; legge e scrive solo via API   |

`pnpm layers` fa fallire la CI se una dipendenza viola la tabella (`.dependency-cruiser.cjs`).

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

Verifica, supplenze e orario sono **app nuove di questo repository**, una per strumento
(apps/verifica (nuova), apps/supplenze (nuova), apps/orario (nuova), da fare): ognuna si pubblica e funziona da sola
(salvataggio nel browser, import ed export su file) e si collega al registro con l'accesso dei client
OAuth 2 + PKCE di PRV-2 (`apps/api/src/client-access/`, rotte `/client/…`) quando la scuola lo ha. Il
motore è lo stesso del registro (`packages/domain`, più un pacchetto per le prove); i controlli
dell'interfaccia vanno in packages/ui (nuovo). Non si usano il compositore `~/Sites/verifiche` né
`teachers-table` (scelta dell'umano del 19/11).

Piano e schede (TOOL-0…TOOL-4): `docs/plans/2026-11-18-strumenti-separati.md`.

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
