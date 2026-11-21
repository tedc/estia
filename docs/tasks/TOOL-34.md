# TOOL-34 — «Verifica»: platform, linea del tempo ed escape room

Messa da parte dall'umano il 21/11/2026: non è una priorità (decisione 2026-11-21 «Il cassetto del docente»).

- Priorità: P2
- Area: Strumenti separati › Verifica › Giochi
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: i giochi di TOOL-33 (regole, contenuti, viste)
- Esempio: `tools/verifiche/packages/giochi/src/Platform.tsx`, `tools/verifiche/packages/giochi/src/LineaDelTempo.tsx`,
  `tools/verifiche/packages/giochi/src/Escape.tsx` con gli editor `tools/verifiche/packages/giochi/src/editor/EditorLinea.tsx`
  e `tools/verifiche/packages/giochi/src/editor/EditorEscape.tsx`
- Controllo: test delle regole dei tre giochi, e2e (una partita per gioco, da tastiera), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Va dopo TOOL-33.

Fatto quando:

1. **Platform**: il gioco a livelli con le domande del mazzo, giocabile da tastiera, con movimento ridotto se il
   sistema lo chiede.
2. **Linea del tempo**: eventi da mettere in ordine sulla linea, con il suo editor.
3. **Escape room**: stanze con enigmi e codici, con il suo editor.
4. Ogni gioco ha un'alternativa accessibile (senza tempo, senza riflessi rapidi) per chi ne ha bisogno.
