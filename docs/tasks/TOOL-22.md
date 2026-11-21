# TOOL-22 — «Verifica»: immagini negli esercizi, numeri sulla figura, abbina sulla figura, galleria

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi (dentro il registro le immagini sono allegati: TOOL-50)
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

Il modello, il compositore e il foglio sono uguali nei due modi (decisione 2026-11-21); dove si salva
l'immagine cambia: nel file da solo, come allegato del registro dentro (TOOL-50).

Fatto quando:

1. **Immagine in ogni esercizio**: da file o da indirizzo, larghezza in cm, sopra o a destra, con le righe da
   scrivere accanto alla figura quando è a destra; testo alternativo obbligatorio (accessibilità).
2. **Numeri sulla figura** messi dal docente con il puntatore o la tastiera (massimo 30), stampati sul foglio.
3. **Abbina sulla figura**: i numeri della figura con una banca di parole e distrattori; oppure termine e
   definizione come oggi. Fila B mescola la banca; la semplificata può togliere i distrattori (TOOL-24).
4. **Galleria**: le immagini usate restano a disposizione per altre prove, con nome e ricerca. Da solo stanno nel
   browser e nel Drive; dentro il registro sono gli allegati del docente (TOOL-50): qui il modello e la vista,
   la galleria guarda una sorgente che i due modi riempiono a modo loro.
5. Le immagini sono ridotte a un peso ragionevole prima di salvarle, e il limite è detto al docente: da solo
   nel file, dentro il registro nel limite degli allegati. Nessuna immagine va a un servizio esterno.
