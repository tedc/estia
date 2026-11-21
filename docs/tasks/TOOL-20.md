# TOOL-20 — «Verifica»: i tipi di esercizio completi come nel vecchio strumento

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/model.ts` (`ChoiceExercise`, `TrueFalseExercise`, `OrderExercise`,
  `FillExercise`), `packages/test-paper/src/versions.ts`, `packages/test-paper/src/correction.ts`,
  `packages/test-paper/src/parse.ts`, `apps/verifica/src/components/exercise-panel.tsx`,
  `apps/verifica/src/components/sheet.tsx`, `apps/verifica/src/work.ts` (versione del file)
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (tipi `chiusa` con `colonne` e `perche`, `vf` con
  `perche`, `etichettaPerche`, `vfStile`, `ordina` con `ordinaStile`, `lacune()`) e il foglio
  `tools/verifiche/packages/prove/src/FoglioProva.tsx` (`CompletaFoglio`)
- Controllo: test di `packages/test-paper` per ogni campo nuovo (fila B, semplificata, correzione), migrazione
  del file, e2e di `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. I sette tipi ci sono, ma con meno forme del vecchio.

Fatto quando:

1. **Scelta multipla**: opzioni su una o due colonne; «Perché?» con due righe sotto le opzioni.
2. **Vero o falso**: una riga «Perché/Motiva» sotto ogni affermazione, con l'etichetta che sceglie il docente;
   stile a tabella o in riga (`vfStile`).
3. **Metti in ordine**: elenco numerato oppure linea del tempo con le caselle per le lettere (`ordinaStile`).
4. **Completa con la scelta nel testo** (la «giusta» fra due o tre parole stampate nel punto): una sintassi nuova
   che non tocca quella di oggi (`[[parola|altra accettata]]` resta risposte accettate), con fila B che mescola
   le parole del punto e correzione automatica.
5. Ogni campo nuovo ha un valore iniziale che rilegge i file di oggi senza cambiarli (migrazione della versione).
