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
