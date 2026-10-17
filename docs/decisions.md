# Decisioni

Ogni voce: data, decisione, perché, alternative scartate. Le voci non si cancellano: una
decisione superata si segna come tale e si rimanda a quella nuova.

## 2026-10-17: riscrivere da zero in TypeScript invece di partire da un fork

**Decisione.** Progetto nuovo in TypeScript/Node. giua@school resta il **riferimento per le
regole di dominio** (scrutini, pagelle, colloqui): stessa licenza AGPL, quindi si può studiare
e, se serve, riprendere codice citandone la provenienza.
**Perché.** Il prodotto va oltre il registro (strumenti per i docenti, integrazioni, API
pubbliche, agenti AI) e si vuole un solo linguaggio dal server all'app.
**Scartate.** Fork di giua@school (PHP/Symfony, codice buono ma un solo manutentore e interfaccia
lato server); LAMPSchool (circa 2.600 query SQL concatenate, login MD5: non certificabile).

## 2026-10-17: primo modulo il registro core, prima utenza le superiori

**Decisione.** Voti, assenze, argomenti, famiglie per la secondaria di II grado; modello dati
aperto agli altri ordini. Scuola pilota: IPSEOA «Buontalenti», Firenze.

## 2026-10-17: Docker su Coolify, server in UE

**Decisione.** Container standard; il nostro servizio su Coolify in UE; le scuole possono
installare con `docker compose`.
**Perché.** Server sempre acceso (job, notifiche, audit), dati sotto il nostro controllo
(requisito per ISO 27001 e ACN), stesso artefatto per noi e per chi installa in proprio.
**Scartate.** Vercel + Neon (serverless, dati fuori controllo); Kubernetes (troppo per ora).

## 2026-10-17: AGPL-3.0-or-later

**Perché.** Chi offre il registro come servizio deve pubblicare le proprie modifiche: nessuno
può prenderlo e rivenderlo chiuso. Compatibile con giua@school e LAMPSchool (AGPL).

## 2026-10-17: NestJS 12 su Fastify per l'API

**Perché.** Struttura a moduli, dependency injection e guard per i ruoli: convenzioni forti per
molti contributori (chi arriva da Symfony si orienta). Fastify è più veloce di Express.
**Scartate.** Fastify o Hono da soli (meno convenzioni per un dominio grande).

## 2026-10-17: TypeScript 6.0, non 7.0

**Perché.** TypeScript 7 (compilatore nativo) è uscito, ma la CLI di NestJS 12 dipende da
`~6.0` e Nest ha bisogno di `emitDecoratorMetadata`. Si passa a 7 quando Nest lo supporta.

## 2026-10-17: Drizzle invece di Prisma

**Perché.** Migrazioni in SQL leggibile e rivisto, policy RLS e grant scritti accanto allo
schema, nessun database ombra. In arthistory `prisma migrate diff --shadow-database-url` ha
svuotato il database di produzione (09/10/2026): qui quel percorso non esiste.

## 2026-10-17: Row-Level Security di Postgres per l'isolamento tra scuole

**Perché.** L'isolamento non deve dipendere da un `WHERE` ricordato in ogni query. Con un ruolo
applicativo senza `BYPASSRLS` e `set_config` locale alla transazione, un errore nel codice
mostra zero righe, non quelle di un'altra scuola. Vedi `docs/architecture.md`.

## 2026-10-17: zod 4 per la validazione e l'OpenAPI, senza nestjs-zod

**Perché.** `nestjs-zod` 5.5 supporta Nest fino alla 11. zod 4 genera da solo JSON Schema per
OpenAPI 3.0; la pipe di validazione è di 20 righe (`apps/api/src/common/zod-validation.pipe.ts`).
Una dipendenza in meno, e gli stessi schemi servono anche alla webapp.

## 2026-10-17: pacchetti in CommonJS

**Perché.** Nest funziona in CommonJS senza attriti; Next e vitest consumano CommonJS senza
problemi. Si rivaluta quando Nest sarà nativamente ESM.

## 2026-10-17: Biome invece di ESLint + Prettier

**Perché.** Un solo strumento, una sola configurazione, molto veloce. `useImportType` è spento:
Nest legge i tipi dei parametri del costruttore a runtime e un `import type` li cancellerebbe.

## 2026-10-17: niente MinIO nel compose di sviluppo

**Perché.** L'immagine Docker ufficiale di MinIO non è più scaricabile dal registro pubblico. Oggi nessuna
funzione usa file: lo storage si sceglie quando serve (voce in `docs/gaps.md`).

## 2026-10-17: AGENTS.md unica guida, CLAUDE.md è un link

**Perché.** Il progetto si sviluppa con più agenti (OpenCode, Claude Code). Il contenuto esiste
una volta sola (modello storytold/artcraft). `memory/` contiene solo `memory/current-task.md`; gli altri
file lì sono link ai documenti in `docs/`. Tutta l'organizzazione è in git: niente cartelle
private come `craftrules/`, `log/`, `plan/` in storytold/photocraft.
