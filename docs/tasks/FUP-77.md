# FUP-77 — Resoconti delle sedute: connettori automatici opzionali

- Priorità: P2
- Area: Organi, resoconti di connessione
- Livello: difficile
- Chi: —
- File: `apps/api/src/meeting-connections/`, `packages/contracts/src/meeting-connections.ts`, `packages/domain/src/meeting-connections.ts`, `packages/db/src/schema/meeting-connections.ts`
- Esempio: import manuale e limiti in `docs/meeting-connections.md`; decisione del 9/11 in `docs/decisions.md`
- Controllo: provider finto nei test, isolamento fra scuole, accessi negati e GLO, idempotenza e report incompleti; poi `pnpm check`
- Fatto quando: Per **un primo fornitore scelto con l'umano**, una ricognizione sulle API ufficiali
  conferma licenze, scope minimi, chi può leggere e come identificare la singola occorrenza,
  senza affidarsi al solo URL riusabile. Ogni scuola configura e autorizza il proprio accesso;
  credenziali revocabili mai in audit o frontend. Il connettore porta all'anteprima e alla conferma umana,
  conserva provenienza e abbinamenti senza modificare appello, quorum, firme o verbali, gestisce
  retry/doppioni e indisponibilità del report. Il flusso manuale continua a funzionare.

**Stato:** TODO differito per scelta dell'umano del 10/11. Il flusso manuale resta quello
disponibile; non avviare i connettori come completamento obbligatorio dell'importazione CSV.

Perimetro: il progetto open source non dipende da una scuola o da una coppia di fornitori.
Meet, Teams, Zoom, Cisco Webex e piattaforme ospitate dagli istituti sono possibili candidati,
non integrazioni gia implementate ne una promessa di API equivalenti. Verificare ogni fornitore
separatamente; aggiungere un connettore alla volta, con configurazione e autorizzazioni per
scuola, senza legare il confronto delle presenze a uno specifico fornitore. Gli altri connettori
avranno schede proprie quando si decide di svilupparli. Nessuno scraping dei portali.

Un tenant scolastico non e un prerequisito per scrivere codice o test: usare risposte simulate
delle API, senza credenziali o dati reali nel repository. Distinguere nei documenti test automatici
e verifica dal vivo. Quest'ultima richiede un ambiente autorizzato e la verifica di permessi,
policy e licenze. Prima dell'attivazione reale ogni istituto valuta con il DPO dati minimi,
informativa e conservazione; non promettere che ogni installazione esponga lo stesso report.
