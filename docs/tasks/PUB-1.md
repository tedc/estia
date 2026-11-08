# PUB-1 — `publiccode.yml` completo e Developers Italia

- Priorità: P2
- Area: 
- Livello: media
- Chi: —
- File: `publiccode.yml`
- Esempio: —
- Controllo: il validatore di publiccode, poi `pnpm check`
- Fatto quando: il file passa il validatore ufficiale e il progetto è nel catalogo

**Fatto il 8/11:** `publiccode.yml` completo (standard 0.4, estensione italiana 1.0: descrizioni it/en, categorie e ambito dalle liste, dipendenze, `it.piattaforme`) e controllato senza rete da `pnpm publiccode:check` (`scripts/check-publiccode.mjs`, dentro `pnpm check`); procedura di validazione e pubblicazione in `docs/releasing.md`. Restano all'umano: indirizzo del repository pubblico e contatti (i `TODO`), validatore ufficiale e iscrizione al catalogo.
