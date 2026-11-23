# AGENTS.md: guida per agenti AI e contributori

Registro elettronico **open source** (AGPL-3.0) per le scuole italiane, in TypeScript.
Per **ogni ordine di scuola**: infanzia, primaria, secondaria di primo e secondo grado, CPIA,
istituti comprensivi (decisione del 20/11; il core è nato sulle superiori, il resto è in
`docs/plans/2026-11-20-tutti-gli-ordini.md`). Ogni documento della scuola si compila nel registro
(`docs/plans/2026-11-20-documenti-automatici.md`).
Per **tutte le persone della scuola**, ognuna con la sua vista: docenti, presidenza, segreteria e
amministrativi, alunni, genitori, e i collaboratori scolastici (il foglio delle supplenze, SUB-9).
Obiettivo: un servizio certificabile (ISO 27001, qualificazione ACN) costruito attorno al
lavoro vero dei docenti, con API pubbliche, integrazioni e agenti AI controllati.
Questo file vale per ogni agente (OpenCode, Claude Code, …): `CLAUDE.md` è un link a questo.
Leggi questo file, poi `memory/current-task.md`, poi solo i documenti che servono al compito.

## 1. Orientamento (5 minuti)

| Leggi                         | Perché                                                              |
|-------------------------------|---------------------------------------------------------------------|
| `memory/current-task.md`      | Stato vivo: cosa è in corso, cosa manca, prossima azione            |
| `docs/architecture.md`        | Mappa dei pacchetti, livelli, multi-tenant con RLS, flusso dei dati |
| `docs/development.md`         | Installare, avviare, testare, migrare, risolvere i problemi         |
| `docs/contributing.md`        | Regole di contributo e ricette («aggiungere un endpoint», …)        |
| `docs/data-model.md`          | Entità di dominio e loro significato normativo                      |
| `docs/auth.md`                | Accesso con password, SPID, CIE; metodi ammessi per ruolo           |
| `docs/decisions.md`           | Decisioni prese e perché: leggile prima di proporre alternative     |
| `docs/gaps.md`                | Cosa manca, in ordine di priorità: la lista da cui scegliere lavoro |
| `docs/rules/`                 | Standard: stile, test, API, database, privacy e AI                  |
| `docs/compliance/`            | GDPR, accessibilità AgID, ACN, AI Act, parità con i concorrenti     |
| `<pacchetto>/AGENTS.md`       | Regole e ricette locali del pacchetto che stai toccando             |

## 2. Mappa del codice

```text
apps/
  api/          L2  NestJS 12 su Fastify: l'unica API (REST + OpenAPI su /docs)
  web/          L2  Next.js 16: PWA per docenti, famiglie, studenti, segreteria
  verifica/     L2  strumenti a sé, siti statici collegabili al registro (PRV-2): compositore
  supplenze/        delle verifiche, cruscotto delle supplenze, generatore dell'orario;
  orario/           `apps/orario` è il modello (docs/architecture.md › Strumenti separati)
  lezioni/      L2  «Lezioni»: check-deck dei file (LEZ-14), la tela e la pagina della proiezione (LEZ-8)
packages/
  domain/       L0  regole pure (voti, medie, id): solo built-in di Node
  contracts/    L0  schemi zod delle richieste/risposte API: solo zod
  client/       L0  client TypeScript generato dall'OpenAPI (`/docs-json`): solo fetch
  test-paper/   L0  regole di una prova (punti, voto, fila B, semplificata, formule): niente dipendenze
  lesson-deck/  L0  regole di una presentazione di «Lezioni» (file v1, controlli, proiezione): niente dipendenze
  db/           L1  Drizzle + Postgres: schema, migrazioni SQL, RLS, withTenant()
  ui/           L1  controlli e blocchi accessibili (React Aria) della web e degli strumenti
  tool-kit/     L1  base degli strumenti: collegamento PKCE, salvataggio browser/file/Drive
docker/             Postgres (ruoli), immagini di produzione di api e web (docs/deploy.md)
scripts/            controlli di repository (percorsi citati nei documenti, Dockerfile)
tools/              sottomoduli git di strumenti a sé (verifiche; supplenze in arrivo): solo lettura,
                    hanno regole proprie e restano fuori da lint, livelli e controlli
```

**I livelli sono controllati** da `pnpm layers` (dependency-cruiser, `.dependency-cruiser.cjs`):
un pacchetto usa solo livelli più bassi; `web` non tocca mai `db` né `domain`, passa dall'API.
Un pacchetto nuovo va registrato lì e in `docs/architecture.md`.

## 3. Regole d'oro

Valgono più di qualsiasi funzionalità. Ognuna ha un controllo automatico o un test.

1. **Mai vedere i dati di un'altra scuola.** I dati di una scuola si toccano solo dentro
   `withTenant()` (`packages/db/src/tenant.ts`). Ogni tabella con dati di scuola ha
   `school_id`, una policy RLS e un test in `packages/db/src/rls.test.ts`. L'API si collega
   come `registro_app`, che non possiede le tabelle e non ha `BYPASSRLS`; il login usa
   `registro_auth`, che non vede dati scolastici.
2. **Mai perdere né riscrivere un atto.** Il registro ha valore di atto pubblico: voti,
   assenze e firme non si cancellano e non si sovrascrivono. Si **annullano** con motivo,
   autore e data, e ogni azione finisce in `audit_log`, che per l'app è solo in aggiunta.
3. **Ogni azione è un caso d'uso.** La logica vive in `domain` e dietro un endpoint dell'API.
   Web, app mobile, integrazioni e agenti AI chiamano la stessa API: niente logica nei
   controller, nei componenti o in scorciatoie riservate.
4. **L'AI propone, la persona decide.** Nessun nome o dato identificativo non necessario va a
   un modello; i fornitori sono dichiarati con dove trattano i dati; ogni azione assistita
   è registrata come `actorKind: 'agent'` e confermata da una persona. Vedi
   `docs/rules/privacy-ai.md`.
5. **L'API pubblica non si rompe.** Id con prefisso (`stu_…`, `packages/domain/src/ids.ts`):
   si aggiungono prefissi, non si rinominano. I valori enumerati si aggiungono, non si
   cambiano; i client tollerano valori sconosciuti. Codici di errore stabili.
6. **I test non toccano mai un database vero.** `assertTestDatabase()` rifiuta database il cui
   nome non contiene `test` o che non sono locali. Migrazioni: SQL rivisto, solo additive,
   mai `drizzle-kit push`, mai un database ombra (`docs/rules/database.md`).
7. **Configurazione che fallisce subito.** Variabili d'ambiente validate all'avvio con zod,
   tutti gli errori insieme (`apps/api/src/config.ts`).
8. **Accessibile per tutti.** WCAG 2.1 AA, `lang="it"`, contrasto e tastiera: è un obbligo di
   legge per la PA (`docs/compliance/agid-accessibilita.md`).

## 4. Scegliere il lavoro

1. `memory/current-task.md`: se c'è un compito in corso, si continua quello.
2. `docs/roadmap.md` › **Fase attuale**.
3. `docs/gaps.md`: prendi la prima scheda libera del tuo livello (`/prendi-compito`).
4. `docs/known-issues.md` se stai correggendo un problema.

## 5. Prima di chiudere un compito

```sh
docker compose up -d        # Postgres di sviluppo: senza, i test RLS vengono saltati
pnpm check                  # lint + typecheck + test + livelli + documenti + Dockerfile
pnpm build                  # se hai toccato apps/ o la configurazione di build
```

Il commit stesso rilancia `pnpm check` (hook `.githooks/pre-commit`, attivato da `pnpm install` su una copia nuova o da `pnpm prepare`) e
lo rifiuta se è rosso; i commit che toccano solo `docs/` e `memory/` non lo rilanciano.

Poi, sempre:
- una riga in `docs/devlog.md` (cosa è entrato, numeri, cosa resta aperto);
- aggiorna `memory/current-task.md` (stato, prossima azione);
- se hai preso una decisione tecnica, una voce datata in `docs/decisions.md`;
- se hai chiuso o scoperto una mancanza, aggiorna `docs/gaps.md`.

Le sessioni finiscono all'improvviso: diario + `memory/current-task.md` + albero verde sono il modo in
cui il prossimo agente riprende. Tieni il progetto compilabile a ogni passo.

## 6. Agenti in parallelo

- Ognuno modifica solo i file del proprio compito. File condivisi (`packages/db/src/schema/index.ts`,
  `apps/api/src/app.module.ts`, `docs/gaps.md`): modifiche piccole, rileggi prima di scrivere.
- Una funzionalità nuova va in un **modulo nuovo** (`apps/api/src/<area>/`), non allarga un file condiviso.
- Una migrazione per volta: due agenti non generano migrazioni nello stesso momento.
- Se il lavoro di un altro rompe la build, aspetta e riprova: non correggere i suoi file.

## 7. Convenzioni

- Codice, commenti, commit e nomi in **inglese**; documentazione e interfaccia in **italiano**.
- Commit convenzionali: `feat(api): …`, `fix(db): …`, `docs: …`, `test(domain): …`.
- Due spazi, apici singoli, Biome (`pnpm format`). Dettagli: `docs/rules/code-style.md`.
- Tabelle Markdown allineate con spazi: si leggono nel terminale e nei diff.
- **Niente scelte della scuola fisse nel codice**: ordini, priorità, categorie, soglie che un'altra
  scuola potrebbe decidere diversamente sono parametri della scuola (un gruppo di
  `apps/api/src/school-settings/criteria.ts` o una tabella per scuola), con un valore iniziale e una
  schermata per cambiarli. Il repository deve servire a chiunque scriva codice per la scuola.
- **Ogni flusso della scuola è ibrido, carta e registro**: la scuola sceglie quali forme usa (solo
  registro, solo carta, entrambe; `ActChannel` in `packages/domain/src/paper-or-register.ts`), e
  l'atto fatto su carta si registra nel registro con autore e data, si annulla con motivo e non si
  cancella (`paperRecordColumns()`, `apps/api/src/common/paper-records.ts`, il foglio stampabile
  `apps/web/src/components/print-sheet.tsx`).
- Mai committare `.env`, chiavi o dati reali di studenti. Dati di esempio sempre inventati.
- Mai `git push`, `git reset --hard`, `rm -rf` o operazioni sul database di produzione senza
  conferma esplicita dell'umano. L'umano è l'architetto: non ridisegnare l'applicazione.

## 8. Tutto deve restare usabile da OpenCode

L'umano prosegue spesso con OpenCode e modelli gratuiti, con poco contesto. Quindi, sempre:
- tutto ciò che serve sta **nel repository**: niente percorsi temporanei, memorie private di un
  agente o documenti esterni come unica fonte (il mockup è in `docs/design/mockup/`);
- le mancanze sono **schede piccole e autosufficienti**, una per file in `docs/tasks/`, con
  l'indice corto in `docs/gaps.md` e un **livello** (facile per un modello gratuito, media con
  `/rivedi`, difficile per un modello forte, umano); una scheda nuova segue la stessa forma;
- una ricetta che si ripete diventa un comando in `.opencode/commands/` (`.claude/commands` è un
  link): `prendi-compito`, `rivedi`, `modulo-api`, `nuova-schermata`, `nuova-tabella`, `nuovo-strumento`, `check`, `handoff`;
  per «Lezioni» `lezione-scrivi` e `lezione-valida`;
- niente funzioni riservate a un solo strumento: ogni `CLAUDE.md` è un link al suo `AGENTS.md`,
  `opencode.json` carica `memory/current-task.md`;
- l'umano lavora «come un treno»: l'agente porta a termine tutti i passi da solo e si ferma solo
  per azioni sulla macchina o verso l'esterno (sudo, `/etc/hosts`, push, servizi esterni);
  commit solo dopo `pnpm check` verde, mai concatenato con `;`;
- l'umano sceglie il modello con `oc` (`~/Sites/coder`, fuori da questo repository: profili dei
  modelli gratuiti che si riparano da soli); il repository non ne dipende, basta OpenCode.
