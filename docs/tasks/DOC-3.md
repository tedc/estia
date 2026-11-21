# DOC-3 — Documenti compilati da un modello, per ogni ambito

- Priorità: P0
- Area: Documenti › Compilazione
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/documents.ts` (vincolo `school_documents_scope_check`), il servizio
  `apps/api/src/documents/documents.service.ts`, il dominio `packages/domain/src/documents.ts`
  (`documentTransition`), la pagina `apps/web/src/app/(app)/documenti/page.tsx`, i permessi sugli allegati in
  `apps/api/src/attachments/owner-access.ts`
- Esempio: lo stato draft → submitted → approved di oggi e la restituzione con motivo
- Controllo: test RLS, e2e dell'API (il docente compila il suo, il collega non lo vede, approvato non si cambia),
  e2e della webapp con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare ogni documento fatto a mano. Oggi un documento deve avere una cattedra,
tranne il 15 maggio: non si possono scrivere la relazione del coordinatore, la scheda di un progetto, la
relazione di una funzione strumentale. Si allarga quello che c'è, non si fa un secondo sistema.

Fatto quando:

1. **Migrazione additiva** su `school_documents`: un tipo nuovo in fondo a `DOCUMENT_KINDS` (per esempio
   `custom`), il collegamento alla versione del modello (DOC-1) e l'oggetto dell'ambito (cattedra, classe,
   persona, progetto, uscita, dipartimento, plesso, scuola). Il vincolo dell'ambito vale come oggi per i quattro
   tipi vecchi e si allarga per `custom`. Gli indici unici di oggi (`school_documents_teaching_unique` e
   `school_documents_class_unique`, un documento per tipo e cattedra o classe) valgono solo per i quattro tipi
   vecchi: per `custom` l'unicità è per modello, oggetto dell'ambito e anno.
2. **Compilare**: si apre il documento dal modello e il registro mette la bozza con le fonti di DOC-2. Il campo
   precompilato si cambia a mano; si salva una versione nuova, mai si sovrascrive.
3. **Annullare con motivo**: un documento consegnato per errore si annulla con motivo, autore e data, e resta
   visibile come annullato. Approvato resta definitivo (trigger di oggi). Ogni azione in `audit_log`.
4. **Chi vede e chi scrive**: deciso dalla versione del modello (DOC-1, punto 4) e dall'ambito: il docente della
   cattedra, il coordinatore per la classe, il referente per il progetto, la presidenza e i destinatari sempre.
5. **Allegati**: un tipo di proprietario nuovo in fondo a `ATTACHMENT_OWNER_KINDS` solo se `school_document` non
   basta; i permessi si ereditano dal documento.
6. **I quattro tipi di oggi** restano compatibili: l'API di oggi risponde come prima.
7. **Carta**: il canale del modello (DOC-1, punto 4) vale anche qui; stampa e consegna su carta le fa DOC-6.

## Fatto (21/11/2026)

1. Migrazioni `0300_doc_3_filled_documents` (generata, rivista) e `0301_doc_3_filled_documents_rls`: `custom` in
   fondo a `DOCUMENT_KINDS`; su `school_documents` il modello, la versione e l'ambito (chiavi esterne composte: la
   versione è del modello, l'ambito è quello del modello), l'oggetto (`person_id`, `trip_id`, `body_id`,
   `campus_id`, oltre a `teaching_id` e `class_group_id`, ora nullo per gli oggetti che non sono una classe) e le
   colonne dell'annullamento; il vincolo dell'ambito vale come prima per i quattro tipi vecchi, il nuovo
   `school_documents_template_check` dice quale oggetto mette ogni ambito; gli indici unici di prima valgono solo
   per i quattro tipi vecchi e non contano i documenti annullati, `school_documents_template_unique` è uno per
   modello, oggetto e anno. `document_versions.values` tiene i valori dei campi.
2. Compilare: `POST /documents` con `kind: 'custom'` apre il documento dall'ultima versione del modello con la
   bozza delle fonti di DOC-2 (`readSources`, `prefillDefinition`); i valori dati cambiano quelli precompilati;
   `POST /documents/:id/versions` con `values` salva una versione nuova (`checkDocumentValues`,
   `documentText` in `packages/domain/src/filled-documents.ts`); la consegna chiede i campi obbligatori.
3. Annullare: `POST /documents/:id/cancel` con motivo (anche per i quattro tipi di prima); il documento resta,
   annullato, e non prende né versioni né cambi di stato (trigger `registro_guard_document_cancelled`);
   approvato non si annulla (trigger di prima); tutto in `audit_log`.
4. Chi vede e chi scrive: `filledDocumentRights` dalla versione (`filledBy`, `visibility`, `recipients`) e dalle
   relazioni che l'API trova (`apps/api/src/documents/filled-documents.ts`): docente della cattedra,
   coordinatore e consiglio di classe, la persona, chi organizza l'uscita, il presidente del dipartimento, il
   responsabile del plesso, segreteria e presidenza; la presidenza e i destinatari leggono sempre. Approva per
   ora la presidenza (il percorso è DOC-5). Il controllo di chi compila è alla creazione, come chiedeva DOC-2.
5. Allegati: basta `school_document`; i permessi vengono dal documento, e un documento annullato non prende
   allegati. Un campo `attachment` nomina solo un file allegato a quel documento.
6. I quattro tipi di prima rispondono come prima, con i campi nuovi (`templateId`, `templateVersion`, `scope`,
   `objectId`, `cancellation`, `values` nulli); `classGroupId` diventa nullable nel contratto.
7. Carta: il canale resta nella versione del modello; stampa e consegna su carta sono di DOC-6.

Schermata: «Dai modelli della scuola» in `/documenti` (`apps/web/src/app/(app)/documenti/template-documents.tsx`),
e2e `apps/web/e2e/documents.e2e.ts`. Restano: progetti (`scope_not_available` fino a DOC-12), uscite,
dipartimenti e plessi solo da API (nessuna scelta dell'oggetto nella schermata), famiglie solo per i documenti
con una classe, chi approva scelto dalla scuola (DOC-5).
