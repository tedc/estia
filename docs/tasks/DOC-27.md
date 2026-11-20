# DOC-27 — Cambiare nome, descrizione e dove si applica un modello in uso

- Priorità: P1
- Area: Documenti › Motore dei modelli
- Livello: difficile
- Chi: —
- File: `apps/api/src/document-templates/document-templates.service.ts` e `.controller.ts`,
  `packages/contracts/src/document-templates.ts`, `packages/db/src/schema/document-templates.ts`, le migrazioni
  `packages/db/drizzle/0284_doc_1_document_templates.sql` e `0285_doc_1_document_templates_rls.sql` (da leggere,
  non da modificare)
- Esempio: la versione nuova di un modello (`POST document-templates/:id/versions`, DOC-1)
- Controllo: e2e dell'API in `apps/api/src/document-templates/`, test RLS in `packages/db/src/rls.test.ts`, poi
  `pnpm check`

Resta da DOC-1 (chiusa il 20/11/2026). Oggi nome, descrizione, ordini di scuola, indirizzi e anni di corso di un
modello in uso non si cambiano: serve un modello nuovo, e i documenti già compilati restano sul vecchio.

Fatto quando:

1. La presidenza o la segreteria (`register.admin`) cambia nome, descrizione e dove si applica un modello in uso,
   con un endpoint suo; il nome resta unico fra i modelli in uso (`document_templates_active_name_unique`).
2. Il valore di prima non si perde: ogni cambio finisce in `audit_log` con il prima e il dopo (o in una tabella
   solo in aggiunta, se la revisione lo preferisce: scriverlo in `docs/decisions.md`).
3. Un modello ritirato non si cambia (409 con un codice stabile).
4. Migrazione rivista e solo additiva: al massimo un `GRANT UPDATE` sulle colonne cambiate per `registro_app`.
