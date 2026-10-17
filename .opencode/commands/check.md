---
description: Esegue tutti i controlli del repository e corregge ciò che fallisce
---
1. Verifica che Postgres sia attivo (`docker compose ps`); se no, `docker compose up -d`.
2. Esegui `pnpm check`.
3. Per ogni errore: trova la causa, correggila con la modifica più piccola possibile, rilancia.
   Non disattivare regole, test o controlli per farli passare.
4. Riassumi cosa hai corretto e cosa resta, con l'output dei comandi.

$ARGUMENTS
