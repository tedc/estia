# TOOL-22 — «Verifica»: immagini negli esercizi, numeri sulla figura, abbina sulla figura, galleria

- Priorità: P1
- Area: Strumenti separati › Verifica
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/model.ts` (nessun campo immagine; `MatchExercise` solo coppie di testo),
  `packages/test-paper/src/versions.ts`, `apps/verifica/src/components/exercise-panel.tsx`,
  `apps/verifica/src/components/sheet.tsx`, il salvataggio `packages/tool-kit/src/document.ts` (peso del file)
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (`immagine*`, `immagineCm`, `righeAccanto`,
  `annotazioni`, `abbina` con `segni` e `distrattori`), `tools/verifiche/packages/prove/src/compositore/Figura.tsx`,
  `tools/verifiche/packages/prove/src/compositore/ScegliImmagine.tsx`, la galleria
  `tools/verifiche/apps/web/src/lib/galleria.ts` e `tools/verifiche/apps/web/src/components/ImmaginiPagina.tsx`
- Controllo: test di `packages/test-paper` (fila B e semplificata con figura e distrattori, correzione
  dell'abbina con banca di parole), test del tool-kit sul peso del file, e2e di `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Non c'è un campo immagine in tutto il modello: niente cartine,
schemi, figure da etichettare. Per «Solo le lettere» (TOOL-16) la figura è proprio quella che manca.

Fatto quando:

1. **Immagine in ogni esercizio**: da file o da indirizzo, larghezza in cm, sopra o a destra, con le righe da
   scrivere accanto alla figura quando è a destra; testo alternativo obbligatorio (accessibilità).
2. **Numeri sulla figura** messi dal docente con il puntatore o la tastiera (massimo 30), stampati sul foglio.
3. **Abbina sulla figura**: i numeri della figura con una banca di parole e distrattori; oppure termine e
   definizione come oggi. Fila B mescola la banca; la semplificata può togliere i distrattori (TOOL-24).
4. **Galleria**: le immagini usate restano a disposizione per altre prove (nel browser e nel Drive), con nome e
   ricerca.
5. Le immagini nel file sono ridotte a un peso ragionevole prima di salvarle, e il limite è detto al docente.
   Nessuna immagine va a un servizio esterno.
