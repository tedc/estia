# PUB-1 — `publiccode.yml` completo e Developers Italia

- Priorità: P2
- Area: 
- Livello: umano
- Chi: —
- File: `publiccode.yml`
- Esempio: —
- Controllo: il validatore di publiccode, poi `pnpm check`
- Fatto quando: il file passa il validatore ufficiale e il progetto è nel catalogo

**Fatto in parte il 8/11:** `publiccode.yml` completo (standard 0.4, estensione italiana 1.0: descrizioni it/en, categorie e ambito dalle liste, dipendenze, `it.piattaforme`) e controllato senza rete da `pnpm publiccode:check` (`scripts/check-publiccode.mjs`, dentro `pnpm check`); procedura di validazione e pubblicazione in `docs/releasing.md`. Restano all'umano: indirizzo del repository pubblico e contatti (i `TODO`), validatore ufficiale e iscrizione al catalogo.

Resta: repository pubblico, TODO di url/contatti, validatore ufficiale, iscrizione al catalogo.
