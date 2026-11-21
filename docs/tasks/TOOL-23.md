# TOOL-23 — «Verifica»: parte scritta, traccia del docente, esclusa e «in alternativa» su ogni esercizio

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: media
- Chi: —
- File: `packages/test-paper/src/model.ts` (campi comuni degli esercizi; oggi righe solo in aperta e formula,
  traccia solo in `OpenExercise.expected` e `FormulaExercise.solution`), `packages/test-paper/src/versions.ts`
  (`buildVersion`), `packages/test-paper/src/points.ts`, `apps/verifica/src/components/exercise-panel.tsx`,
  `apps/verifica/src/components/sheet.tsx`, `apps/verifica/src/components/correct-view.tsx`
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (`righeExtra`, `etichettaRighe`, `traccia`,
  `competenze`, `esclusa`, `domandeInProva`, `alternativa`, `compagnaAlternativa`)
- Controllo: test di `packages/test-paper` (punti con esercizio escluso e con alternativa, numerazione), e2e di
  `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Nel vecchio c'è la richiesta di un docente del 18/10/2026 per
la parte scritta sotto ogni esercizio.

Fatto quando:

1. **Parte scritta** sotto qualsiasi esercizio: numero di righe ed etichetta scelta dal docente («Spiega»,
   «Calcoli»…), con lo stesso spazio (righe, quadretti, bianco) dell'aperta.
2. **Traccia per la correzione** e **competenze** su ogni tipo: nella chiave e in «Correggi», mai sul foglio.
3. **Esclusa**: l'esercizio resta nel compositore ma non va sul foglio né nel totale dei punti.
4. **In alternativa alla precedente**: due esercizi di cui lo studente ne fa uno; sul foglio la scritta, nel
   totale conta una volta sola (come `compagnaAlternativa` nel vecchio), in «Correggi» si sceglie quale ha fatto.
