# TOOL-15 — Salvare nel Google Drive con un client vero

- Priorità: P2
- Area: Strumenti separati › Salvataggio
- Livello: umano
- Chi: — (serve l'umano: un progetto Google Cloud con un client OAuth per il web)
- File: il salvataggio su Drive di `packages/tool-kit/src/` (permesso `drive.file`), i `.env.example` di
  `apps/verifica`, `apps/supplenze`, `apps/orario`
- Esempio: il test con un `fetch` finto del tool-kit
- Controllo: prova a mano headless o dal browser dell'umano: salva, riapri e cambia file su Drive per i tre
  strumenti

Dall'integrazione degli strumenti del 20/11. «Entra con Google» e il salvataggio su Drive sono provati solo con
un `fetch` finto: non c'è un client id. Fatto quando: l'umano crea il client (origini degli strumenti
pubblicati e `localhost`), il client id va nelle variabili d'ambiente di pubblicazione (mai nel repository) e
la prova a mano è scritta in `docs/devlog.md`.
