# FUP-67 — Allegati di prova fuori dal repository

- Priorità: P1
- Area: Pulizia del repository
- Livello: facile
- Chi: —
- File: `apps/web/storage`, `.gitignore`
- Esempio: le righe di `.gitignore` per lo storage locale
- Controllo: `git ls-files apps/web/storage` vuoto, poi `pnpm check`
- Fatto quando: I file di `apps/web/storage/` già tracciati si tolgono dalla storia corrente con `git rm --cached` e `apps/web/storage/` entra in `.gitignore`, senza riscrivere la storia.

Aperto da OPS-1 (8/11): lo stesso problema compare in più giri di integrazione.
