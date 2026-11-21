# TOOL-28 — «Verifica»: scrivere sul foglio, con le formule in ogni campo e sul telefono

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `apps/verifica/src/components/sheet.tsx` (oggi si scrive sul foglio solo l'intestazione),
  `apps/verifica/src/components/exercise-panel.tsx`, `apps/verifica/src/components/formula-editor.tsx` (solo nel
  tipo formula), `apps/verifica/src/components/rich-text.tsx`, `packages/test-paper/src/formula.ts` (sottoinsieme
  piccolo di LaTeX), `apps/verifica/src/app/verifica.css` (telefono)
- Esempio: `tools/verifiche/packages/prove/src/compositore/Blocco.tsx`,
  `tools/verifiche/packages/prove/src/compositore/CampoTesto.tsx` (TipTap, ⌘B, ⌘⇧M),
  `tools/verifiche/packages/prove/src/compositore/EditorFormula.tsx` (MathLive) e
  `tools/verifiche/packages/prove/src/compositore/compositore.css` (pannello dal basso con la maniglia)
- Controllo: test di `packages/test-paper` sulle formule nuove, e2e di `apps/verifica` (scrivere una consegna sul
  foglio, grassetto, una formula da pulsanti), controllo axe dello strumento, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Il vecchio si usava scrivendo direttamente sul foglio; il nuovo
fa scrivere in un pannello a lato e mostra il risultato.

Fatto quando:

1. Consegne, opzioni, affermazioni e testi si scrivono **sul foglio** (testo ricco: grassetto, corsivo,
   elenchi), con il pannello per le impostazioni dell'esercizio; il file resta testo semplice leggibile (niente
   HTML libero), con migrazione se serve.
2. **Formula da pulsanti in ogni campo** (⌘⇧M), non solo nel tipo formula; il LaTeX disegnato copre quello che i
   docenti usano nel vecchio (frazioni, radici, potenze, sistemi, matrici piccole, simboli), con i test.
   Una libreria nuova (TipTap, MathLive o altre) si sceglie qui e si scrive in `docs/decisions.md`.
3. **Telefono e tablet**: il pannello sale dal basso con la maniglia, come nel vecchio; niente scorrimento
   orizzontale a 320 px.
4. Tutto da tastiera e con il lettore di schermo (WCAG 2.1 AA).
