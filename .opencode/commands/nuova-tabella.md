---
description: Aggiunge una tabella con dati di scuola, con RLS e test
---
Aggiungi la tabella descritta qui: $ARGUMENTS

Segui alla lettera `docs/contributing.md` › «Aggiungere una tabella con dati di scuola» e
`docs/rules/database.md`. In particolare: `school_id`, migrazione generata e riletta, migrazione
`--custom` con RLS e grant minimi sul modello di `packages/db/drizzle/0001_rls.sql`, casi in
`packages/db/src/rls.test.ts`, aggiornamento di `docs/data-model.md`. Chiudi con `pnpm check`.
