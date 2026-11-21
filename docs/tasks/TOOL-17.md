# TOOL-17 — Drive: non salvare sopra un file cambiato da un'altra parte

- Priorità: P0 (lavoro perso senza avviso)
- Area: Strumenti separati › Salvataggio (tutti e tre gli strumenti)
- Modo: da solo (il Drive c'è solo fuori dal registro)
- Livello: media
- Chi: —
- File: `packages/tool-kit/src/google-drive.ts` (`saveToDrive`, righe 119-153: `PATCH` per `fileId` senza
  controllo; `DriveFile`, righe 20-24, senza `version`), `packages/tool-kit/src/react/save-panel.tsx`
  (`saveDrive`, righe 104-116; `openFromDrive`), `packages/tool-kit/src/react/use-tool-document.ts`
  (`driveFileId`, `markSaved`, `open`)
- Esempio: il vecchio `tools/verifiche/apps/web/src/lib/archivio-drive.ts` righe 14-75 (legge i metadati prima
  di scrivere e rifiuta con il messaggio `CAMBIATA` se la versione del Drive non è quella su cui si lavorava;
  `SPARITO` se il file non c'è più)
- Controllo: test del tool-kit con il `fetch` finto (salvataggio dopo un cambio altrove rifiutato, file sparito,
  salvataggio normale), poi `pnpm check`; la prova con un client vero resta in TOOL-15

Trovata dal confronto con il vecchio strumento del 21/11. Oggi «Salva su Drive» riscrive il file con un `PATCH`
senza guardare se nel frattempo qualcuno lo ha cambiato: il docente che ha salvato da un altro computer o da
un'altra scheda perde quel lavoro senza saperlo. Il vecchio strumento rifiutava e chiedeva di ricaricare.

Fatto quando:

1. `DriveFile` porta anche `version` (campo `version` dei metadati del Drive, nei `fields` di lista, apertura e
   salvataggio); il documento aperto o salvato da Drive ricorda la versione con il `driveFileId`.
2. Prima di riscrivere, `saveToDrive` legge i metadati: se il file non c'è più (o è nel cestino) o la versione
   non è quella ricordata, non scrive e dà un errore con il motivo, in italiano come il vecchio strumento.
3. Il pannello lo dice e offre due strade chiare: riaprire il file del Drive (perdendo le modifiche di qui) o
   salvarlo come file nuovo nel Drive (niente sovrascrittura silenziosa in nessun caso); il dialogo è quello
   accessibile di `packages/ui` (vedi TOOL-13 punto 4).
4. Vale per «Verifica», «Supplenze» e «Orario» (lo stesso `SavePanel`).
