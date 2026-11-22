# Estia

**La scuola, insieme.**

Estia è un registro elettronico **open source** (AGPL-3.0) per le scuole italiane, scritto in
TypeScript. Vuole servire ogni ordine di scuola (infanzia, primaria, secondaria di primo e secondo
grado, CPIA, istituti comprensivi) e tutte le persone della scuola, ognuna con la sua vista. È
costruito attorno al lavoro vero di chi insegna, con un'unica API pubblica che usano la webapp, le
integrazioni e gli agenti AI, e con l'obiettivo di diventare un servizio certificabile (ISO/IEC
27001, qualificazione ACN). Si può installare in proprio o offrire come servizio.

## Stato

**Non è ancora in uso in una scuola.** Il pilota accanto a un registro ufficiale (fase 4 di
`docs/roadmap.md`) è ancora da fare, e la CI non è mai girata su GitHub (`docs/tasks/INF-1.md`).

Il codice però è molto avanti: API, webapp e database coprono già gran parte della vita di una
scuola secondaria di secondo grado (l'elenco è qui sotto, il dettaglio nella tabella «Chiuse» di
`docs/gaps.md`). Gli altri ordini di scuola sono in corso (`docs/plans/2026-11-20-tutti-gli-ordini.md`).
Quello che manca, in ordine di priorità, è in `docs/gaps.md`: una scheda per voce in `docs/tasks/`.

## Per chi

| Chi                         | Che cosa fa nel registro                                                          |
|-----------------------------|-----------------------------------------------------------------------------------|
| Docenti                     | firma delle ore, appello, voti e giudizi, agenda e verifiche, note, documenti     |
| Coordinatori e consigli     | scrutini, tabellone, verbali, PEI, PDP e PFI, giustificazioni in deroga           |
| Presidenza                  | supplenze, deleghe, circolari, delibere, parametri della scuola, cruscotti        |
| Segreteria e amministrativi | iscrizioni, personale, protocollo, albo, pagoPA, importazioni ed esportazioni CSV |
| Collaboratori scolastici    | foglio delle supplenze del giorno per plesso, classi da vigilare                  |
| Famiglie                    | giornata del figlio, giustificazioni, colloqui, moduli, messaggi, pagella in PDF  |
| Studenti                    | lezioni, compiti, voti e agenda; da maggiorenni, che cosa vedono i genitori       |

## Che cosa c'è oggi

**Registro di classe e del docente**
- firme con ruolo, argomenti e compiti, appello dell'ora, fuori classe ma presente;
- assenze, ritardi e uscite con ora effettiva e autorizzazione, giustificazioni dal registro o dal libretto;
- voti e giudizi, medie per periodo, agenda delle verifiche con i limiti scelti dalla scuola;
- note e provvedimenti disciplinari con organo, ricorso e presa visione;
- Educazione civica, orientamento e PCTO contati dalle lezioni; monte ore e validità dell'anno.

**Fine periodo e inclusione**
- scrutini con proposte, esiti, carenze, recupero e settembre, tabellone, verbale, pagella in PDF;
- PEI, PDP, PFI e PFP con versioni, approvazione, firma della famiglia e scadenze di legge;
- corsi di recupero, sportelli e potenziamento; certificazione delle competenze.

**Scuola e famiglie**
- comunicazioni e circolari con presa visione, adesione allo sciopero e destinatari per plesso;
- colloqui individuali, generali e online; messaggi tra docenti e famiglie;
- moduli e consensi, uscite didattiche e viaggi, deleghe al ritiro;
- notifiche per email, push e riepilogo giornaliero.

**Organi collegiali e segreteria digitale**
- convocazioni, presenze per punto, verbali, delibere con numero legale e voto segreto;
- protocollo informatico con titolario, fascicoli, registro giornaliero e di emergenza;
- albo online e Amministrazione trasparente con pagine pubbliche;
- personale: sportello di ferie e permessi, fascicolo, certificati, decreti, presenze ATA,
  graduatorie e messe a disposizione (MAD) da un modulo pubblico;
- MOF, nomine e rendiconto; pagamenti pagoPA (verso un partner, oggi con driver finto);
- libri di testo e comodato, prenotazione di aule e risorse, statistiche e rischio di dispersione.

**Orario e supplenze**
- orario per plesso, calendario scolastico con chiusure e giorni aggiuntivi;
- generatore dell'orario con desiderata dei docenti e bozze lavorate dal worker;
- cruscotto delle supplenze con banca delle ore, sostegno, anticipi e uscite della classe.

**Documenti, ordini di scuola, sicurezza e accessibilità**
- modelli di documento della scuola, riempiti dai dati del registro, e campagne di consegna (DOC-1..4);
- l'ordine di scuola sta sulla classe, con le regole di ogni ordine e la loro norma (ORD-1..3, ORD-8);
- accesso con password, SPID e CIE, secondo fattore per ruolo, limiti e blocco degli accessi,
  letture e accessi registrati (SEC-1..15, SEC-17, SEC-20);
- interfaccia controllata con axe (WCAG 2.1 AA) e da tastiera, usabile a 320 px (A11Y-1..16, A11Y-18).

## Strumenti a sé

Siti statici che una persona usa anche senza registro e che, se vuole, collega al registro con
OAuth 2 e PKCE: prendono i dati e rimandano **proposte** che una persona conferma.

| Strumento         | Cartella         | Che cosa fa                                                         |
|-------------------|------------------|---------------------------------------------------------------------|
| «Verifica»        | `apps/verifica`  | compositore e correttore delle prove, fila B, versione semplificata |
| «Supplenze»       | `apps/supplenze` | cruscotto delle supplenze del giorno                                |
| «Orario»          | `apps/orario`    | generatore dell'orario nel browser, con import ed export            |
| «Lezioni»         | in progetto      | lezioni a slide con regia e proiezione                              |

Il piano di «Lezioni» è `docs/plans/2026-11-21-lezioni.md`.

## Principi

Valgono più di qualsiasi funzionalità, e ognuno ha un controllo automatico o un test
(`AGENTS.md` › Regole d'oro).

- **I dati di una scuola non li vede un'altra.** Postgres con Row-Level Security su ogni tabella;
  l'API si collega con un ruolo che non può aggirarla.
- **Un atto non si cancella.** Voti, assenze e firme si annullano con motivo, autore e data; ogni
  azione resta in `audit_log`.
- **Tutto passa dall'API.** Webapp, strumenti, integrazioni e agenti AI usano gli stessi casi
  d'uso con gli stessi permessi: niente scorciatoie.
- **L'AI propone, la persona decide.** Nessun dato non necessario va a un modello; ogni azione
  assistita è registrata e confermata da una persona (`docs/rules/privacy-ai.md`).
- **Accessibile per tutti.** WCAG 2.1 AA, come chiede la legge alla PA.
- **Carta e registro.** Ogni flusso funziona su carta, nel registro o in entrambi: lo sceglie la
  scuola, e l'atto su carta si registra con autore e data.
- **Le scelte della scuola sono parametri.** Soglie, priorità, categorie e ordini hanno un valore
  iniziale e una schermata per cambiarli, mai un valore fisso nel codice.
- **L'API pubblica non si rompe.** Id con prefisso, valori enumerati solo in aggiunta, codici di
  errore stabili.

## Architettura in breve

NestJS 12 su Fastify (REST con OpenAPI), Next.js 16 come PWA, PostgreSQL 18 con RLS e Drizzle,
contratti in zod da cui nasce l'OpenAPI, e un client TypeScript generato. I livelli sono
controllati da `pnpm layers`: un pacchetto usa solo livelli più bassi.

| Livello | Pacchetti                                                                         | Contengono                                 |
|---------|-----------------------------------------------------------------------------------|--------------------------------------------|
| L0      | `packages/domain`, `packages/contracts`, `packages/client`, `packages/test-paper` | regole pure, schemi zod, client generato   |
| L1      | `packages/db`, `packages/ui`, `packages/tool-kit`                                 | database e RLS, controlli, base strumenti  |
| L2      | `apps/api`, `apps/web`, `apps/verifica`, `apps/supplenze`, `apps/orario`          | l'API, la webapp, gli strumenti            |

La webapp non tocca mai il database: legge e scrive solo attraverso l'API. Dettagli in
`docs/architecture.md`, modello dei dati in `docs/data-model.md`.

## Avvio rapido

Servono Node.js 22+, pnpm 11 e Docker.

```sh
git submodule update --init                  # strumenti collegati in tools/
pnpm install
cp .env.example .env
docker compose up -d                         # Postgres 18 sulla porta 5433
pnpm build
pnpm --filter @registro/db db:migrate        # tabelle e policy RLS
pnpm --filter @registro/api seed:dev         # una scuola e un docente con password
pnpm dev                                     # web su :3000, API su :3001 (OpenAPI su /docs)
```

**Una scuola di prova piena**, con docenti, studenti, orario, voti, assenze, comunicazioni e
colloqui inventati: avvia API e web sulle porte 3101 e 3100, poi
`pnpm --filter @registro/web demo:school`. Lo script stampa le credenziali e i collegamenti per
entrare come genitore e come studente con uno SPID simulato. I comandi esatti sono in
`docs/development.md` › Webapp con dati di prova. Gli strumenti partono con `pnpm dev` sulle
porte 3010 («Verifica»), 3011 («Supplenze») e 3012 («Orario»).

Messa in produzione con le immagini Docker di API e web: `docs/deploy.md`.

## Contribuire

Le regole sono le stesse per le persone e per gli agenti AI, e stanno in `AGENTS.md`; le ricette
(«aggiungere un endpoint», «aggiungere una tabella») in `docs/contributing.md`.

1. **Scegli una scheda.** `docs/gaps.md` è l'indice delle mancanze per priorità (P0, P1, P2);
   ogni scheda in `docs/tasks/` è piccola e autosufficiente e ha un livello:

   | Livello   | Per chi                                                          |
   |-----------|------------------------------------------------------------------|
   | facile    | chi comincia, o un modello gratuito: schermate e documenti       |
   | media     | come facile, con una revisione (`/rivedi`) prima del commit      |
   | difficile | chi conosce database, RLS, permessi e regole di legge            |
   | umano     | una decisione o un'azione del responsabile del progetto          |

2. **Lavora con o senza un agente.** Il repository è pensato anche per OpenCode e Claude Code:
   i comandi in `.opencode/commands/` (`/prendi-compito`, `/rivedi`, `/modulo-api`,
   `/nuova-tabella`, `/nuova-schermata`, `/check`, `/handoff`) portano una scheda dall'inizio
   alla fine. Lo stato del lavoro in corso è in `memory/current-task.md`.
3. **Controlla.** `pnpm check` (lint, typecheck, test, livelli, documenti, Dockerfile) deve essere
   verde; l'hook di commit lo rilancia. I test non toccano mai un database vero.
4. **Committa** con i commit convenzionali (`feat(api): …`, `fix(db): …`, `docs: …`). Codice e
   commenti in inglese, documentazione e interfaccia in italiano, dati di esempio sempre inventati.

Partecipando accetti il `CODE_OF_CONDUCT.md`.

## Documentazione

| Documento                     | Contenuto                                              |
|-------------------------------|--------------------------------------------------------|
| `AGENTS.md`                   | guida per contributori e agenti AI, regole d'oro       |
| `docs/architecture.md`        | pacchetti, livelli, multi-tenant, flusso dei dati      |
| `docs/development.md`         | installare, avviare, testare, migrare                  |
| `docs/contributing.md`        | regole di contributo e ricette                         |
| `docs/data-model.md`          | entità del registro e loro significato normativo       |
| `docs/api.md`                 | convenzioni dell'API e client TypeScript               |
| `docs/auth.md`                | password, SPID, CIE; metodi e capacità per ruolo       |
| `docs/decisions.md`           | decisioni prese e perché                               |
| `docs/roadmap.md`             | fasi e traguardi                                       |
| `docs/gaps.md`                | che cosa manca, scheda per scheda                      |
| `docs/rules/`                 | stile, test, API, database, privacy e AI               |
| `docs/compliance/`            | GDPR, accessibilità AgID, ACN, AI Act                  |
| `docs/security.md`            | sistema di gestione della sicurezza (ISO/IEC 27001)    |
| `docs/deploy.md`              | immagini Docker e messa in produzione                  |
| `docs/brand.md`               | nome, identità visiva e uso del marchio                |

## Sicurezza

Il registro tratta dati di minori: una vulnerabilità si segnala **in privato**, mai con una issue
pubblica. Come fare: `SECURITY.md`.

## Licenza

GNU Affero General Public License v3.0 o successiva (`LICENSE`). Chi offre questo software come
servizio deve rendere disponibile il codice delle proprie modifiche.
