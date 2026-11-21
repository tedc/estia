# TOOL-51 — «Verifica» dentro il registro: caricare le prove vecchie nell'archivio

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Verifica
- Modo: dentro il registro
- Livello: media
- Chi: —
- File: il convertitore di TOOL-19 in `packages/test-paper/src/` (`parsePaper` in `packages/test-paper/src/parse.ts`),
  `apps/verifica/src/work.ts` (`migrateWork` dei file `estia-tool`), l'elenco di TOOL-49 in
  `apps/verifica/src/app/workspace.tsx`, l'archivio di TOOL-48, gli allegati di TOOL-50
- Esempio: il formato vecchio, `tools/verifiche/packages/prove/src/regole.ts` (`provaManoSchema`,
  `domandeDaJson`) e `tools/verifiche/apps/web/src/lib/file.ts`
- Controllo: test di `apps/verifica` su file d'esempio **inventati** (vecchio strumento, file `estia-tool` di
  oggi, un file non valido), e2e `apps/verifica/e2e/verifica.e2e.ts` in modalità sessione (carica tre file,
  riepilogo, le prove nell'elenco), poi `pnpm check`

Dalla decisione 2026-11-21. È la metà di TOOL-19 dentro il registro: i docenti hanno le prove del vecchio
strumento come `.json` («Scarica») e le prove dello strumento nuovo usato da solo; dentro il registro non si
aprono dal Drive, si caricano una volta nell'archivio del registro. Va dopo TOOL-19 punto 1 (il convertitore),
TOOL-48 e TOOL-49.

Fatto quando:

1. Nell'elenco dentro il registro «Carica prove» accetta uno o più `.json` (del vecchio strumento o file
   `estia-tool` di «Verifica»), li converte nel browser con il convertitore di TOOL-19 e crea una prova nuova
   dell'archivio per ognuno (prima versione con autore e data).
2. Prima di salvare un **riepilogo** per file: titolo, esercizi portati, quello che non si è potuto portare (dal
   convertitore, niente testo perso), file non validi; il docente conferma o toglie un file.
3. Il file originale resta: si conserva con la prova come allegato (così niente si perde se il convertitore
   migliora), e le immagini dentro il file diventano allegati (TOOL-50).
4. Lo stesso file caricato due volte non fa due prove senza dirlo (stesso contenuto: lo strumento avvisa).
5. Nessun dato degli studenti nei file d'esempio dei test; i file veri dei docenti non entrano nel repository.
