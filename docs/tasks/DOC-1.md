# DOC-1 — Modelli di documento della scuola: tabella, versioni e RLS

- Priorità: P0
- Area: Documenti › Motore dei modelli
- Livello: difficile
- Chi: Claude (20/11)
- File: i documenti di oggi in `packages/db/src/schema/documents.ts` (`school_documents`, `document_versions`),
  `DOCUMENT_KINDS` in `packages/domain/src/vocabulary.ts`, il modello con sezioni in jsonb dei piani in
  `packages/db/src/schema/student-plans.ts` e quello dei certificati in `packages/db/src/schema/competences.ts`
  (`competence_models.definition`); tabella nuova in un file nuovo dello schema, registrata in
  `packages/db/src/schema/index.ts`; test RLS in `packages/db/src/rls.test.ts`
- Esempio: il modello per scuola della certificazione delle competenze (`competence_models`), le versioni solo in
  aggiunta di `document_versions`
- Controllo: test RLS (una scuola non vede i modelli di un'altra; `registro_app` non cancella), test del dominio
  sulla validazione della definizione, poi `pnpm check`

Deciso dall'umano il 20/11: «va automatizzato qualsiasi processo di compilazione documenti e invio a segreteria
didattica [...] cerchiamo di ridurre all'osso l'uso di documenti fatti a mano esternamente». Oggi ogni tipo di
documento è un modulo a sé, con quattro tipi fissi (`work_plan`, `taught_programme`, `final_report`,
`may_15_document`) e testo libero. Serve **un motore solo**: la scuola definisce i suoi modelli, il registro li
compila. Questa scheda fa solo i dati del modello. Piano: `docs/plans/2026-11-20-documenti-automatici.md`.

Fatto quando:

1. **Tabella dei modelli per scuola** (document_templates, nuova), con `school_id` e policy RLS: nome, descrizione,
   ambito (cattedra, classe, persona, progetto, uscita, dipartimento, plesso, scuola), ordini di scuola e corsi a
   cui si applica (vuoto = tutti), stato (in uso, ritirato). I valori dell'ambito sono un elenco nuovo in
   `packages/domain/src/vocabulary.ts`, in fondo; i client tollerano valori sconosciuti.
2. **Versioni del modello solo in aggiunta** (document_template_versions, nuova): la definizione in jsonb con
   sezioni e campi. Un documento già compilato resta legato alla versione con cui è nato. Si ritira un modello
   con motivo, autore e data; non si cancella mai.
3. **La definizione è controllata nel dominio** (packages/domain/src/document-templates.ts, nuovo, solo built-in
   di Node): sezioni ordinate, campi tipati (testo, testo lungo, numero, data, scelta, scelta multipla, tabella,
   firma, allegato), obbligatorio sì/no, una fonte dei dati facoltativa per campo o sezione (DOC-2). Errori con
   codici stabili.
4. **Le altre scelte del modello** stanno nella versione, con valori iniziali: chi compila, chi riceve (ufficio o
   ruolo), firme richieste, canale (`ActChannel` di `packages/domain/src/paper-or-register.ts`), protocollo sì/no,
   albo sì/no, visibilità (solo autore e destinatari, consiglio di classe, famiglie). Il percorso vero lo fa DOC-5.
5. **Migrazione SQL rivista e solo additiva** (`docs/rules/database.md`), nessun valore di enum rinominato.
6. Voce datata in `docs/decisions.md` e riga in `docs/data-model.md`.

Fatto il 20/11, da integrare: tabelle `document_templates` e `document_template_versions` (migrazioni 0284-0285:
schema; RLS, grant senza `DELETE`, ritiro una volta con motivo, nessuna versione nuova su un modello ritirato);
dominio `packages/domain/src/document-templates.ts` (definizione, scelte con valori iniziali per ambito, ordini e anni
di corso; codici stabili in `TEMPLATE_PROBLEMS`); vocabolari nuovi in fondo a `packages/domain/src/vocabulary.ts`;
contratti `packages/contracts/src/document-templates.ts`; modulo `apps/api/src/document-templates` (crea, elenca,
legge, versione nuova, ritira) con e2e; test RLS in `packages/db/src/rls.test.ts`; voce in `docs/decisions.md`.
Gli ordini di scuola sono un elenco locale con i valori proposti in ORD-1 (TODO di ORD-2). Seguiti: cambiare nome,
descrizione e dove si applica un modello in uso; i test con il database vanno eseguiti all'integrazione.
