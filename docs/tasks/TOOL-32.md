# TOOL-32 — Strumenti: esportare in Word, risalvare lo stesso file sul disco, condividere

- Priorità: P2
- Area: Strumenti separati › Salvataggio (Word solo per «Verifica»)
- Livello: media
- Chi: —
- File: `packages/tool-kit/src/react/save-panel.tsx`, `packages/tool-kit/src/react/use-tool-document.ts`,
  `packages/tool-kit/src/document.ts`, `apps/verifica/src/components/sheet-panel.tsx`, il foglio
  `apps/verifica/src/components/sheet.tsx`
- Esempio: `tools/verifiche/apps/web/src/lib/word.ts` (con `tools/verifiche/apps/web/src/lib/word.test.ts`),
  `tools/verifiche/apps/web/src/lib/file-collegato.ts` (File System Access) e la condivisione in
  `tools/verifiche/apps/web/src/components/Elenco.tsx` (`navigator.share`)
- Controllo: test di `apps/verifica` sul `.docx` (lo si riapre e si leggono titolo, esercizi, punti), test del
  tool-kit con le API del browser finte, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11.

Fatto quando:

1. **Word**: la prova (fila A, B, semplificata, chiave) si scarica in `.docx` con titoli, esercizi, punti,
   righe e formule leggibili, per chi la ritocca in Word; la libreria si sceglie qui (scritta in
   `docs/decisions.md`, licenza compatibile con AGPL).
2. **Stesso file sul disco**: dove il browser lo permette (File System Access) «Salva» riscrive il file aperto,
   senza scaricarne uno nuovo ogni volta; dove non lo permette resta il download di oggi.
3. **Condividi** il file con `navigator.share` dove c'è (telefono, tablet).
4. I punti 2 e 3 valgono per i tre strumenti (`SavePanel`).
