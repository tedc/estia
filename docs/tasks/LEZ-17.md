# LEZ-17 — «Lezioni» da solo: browser, file e Drive

- Priorità: P2 (da solo dopo: decisione 2026-11-21)
- Area: Strumenti separati › Lezioni (app)
- Modo: da solo
- Livello: media
- Chi: —
- File: apps/lezioni; `packages/tool-kit/src/document.ts` e `packages/tool-kit/src/google-drive.ts`
- Esempio: `apps/orario/src/work-file.ts` e `apps/orario/src/components/files-panel.tsx`
- Controllo: e2e da solo (scrivi, chiudi, riapri dal browser; salva e riapri un file; un'immagine art. 70-bis si
  vede come segnaposto) con `expectAccessible`, `pnpm build`, `pnpm check`

Dipende da LEZ-7.

Fatto quando:

1. Copia nel browser, file `estia-tool` con `tool: 'lezioni'` v1, Drive con `drive.file`; nessun account.
2. Immagini come collegamenti (Commons o indirizzo) o incorporate, con un avviso sulla misura del file.
3. Le immagini con base art. 70-bis non si mostrano in un sito statico: segnaposto con didascalia, e restano nel
   file del docente finché non si apre nel registro.
4. Apertura delle bozze di arthistory (LEZ-15) con il riassunto.
