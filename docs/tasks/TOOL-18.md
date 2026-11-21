# TOOL-18 — «Verifica»: l'archivio delle prove, non una prova per volta

- Priorità: P1
- Area: Strumenti separati › Verifica
- Livello: difficile
- Chi: —
- File: `apps/verifica/src/app/workspace.tsx` (oggi un documento per volta), `apps/verifica/src/work.ts`
  (versione del file e `migrateWork`), il modello `packages/test-paper/src/model.ts` (`TestPaper`),
  `packages/tool-kit/src/google-drive.ts` (`listDriveFiles`: `pageSize=50`, niente pagine, niente cestino),
  `packages/tool-kit/src/react/save-panel.tsx`
- Esempio: il vecchio `tools/verifiche/apps/web/src/components/Elenco.tsx` con
  `tools/verifiche/apps/web/src/lib/archivio.ts`, `tools/verifiche/apps/web/src/lib/archivio-browser.ts`,
  `tools/verifiche/apps/web/src/lib/archivio-drive.ts` (proprietà del file: genere, esercizi, modello, cartella,
  anno) e `tools/verifiche/apps/web/src/components/PortaNelDrive.tsx`
- Controllo: test di `apps/verifica` (elenco, filtri, duplica, modello, migrazione del file), test del tool-kit
  con il `fetch` finto (pagine del Drive, cestino), e2e `apps/verifica/e2e/verifica.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il vecchio teneva tutte le prove del docente; il nuovo apre un
documento alla volta (copia nel browser, file, Drive). Il docente che ha trenta verifiche all'anno deve
ritrovarle.

Fatto quando:

1. **Elenco**: le prove del docente (nel browser e, se è entrato con Google, nel Drive) con titolo, numero di
   esercizi, data dell'ultima modifica; ricerca nel titolo; filtro per cartella e per classe; apri ed elimina
   (nel Drive va nel cestino, con conferma accessibile; nel browser si chiede conferma).
2. **Dati della prova** nuovi in `TestPaper`: cartella, anno di corso, argomenti, età a cui è rivolta
   (`etaTarget` del vecchio), con la migrazione del file (nuova versione in `apps/verifica/src/work.ts`).
3. **Duplica** una prova intera e **modelli**: una prova segnata come modello; «Nuova prova da un modello» ne fa
   una copia con seme nuovo (fila B diversa).
4. Il Drive elenca oltre 50 file (`nextPageToken`) e porta le proprietà per filtrare senza aprire ogni file.
5. **Copia nel Drive**: chi lavorava nel browser porta tutte le prove nel Drive in un passo, senza doppioni
   (come `PortaNelDrive.tsx`).
