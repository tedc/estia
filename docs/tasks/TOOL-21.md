# TOOL-21 — «Verifica»: tabella da completare, frasi, brano con le righe numerate, piano cartesiano

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/model.ts` (`EXERCISE_KINDS`, `Section`), `packages/test-paper/src/points.ts`,
  `packages/test-paper/src/versions.ts`, `apps/verifica/src/components/exercise-panel.tsx`,
  `apps/verifica/src/components/sheet.tsx`, `apps/verifica/src/work.ts`
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (tipi `tabella`, `frasi`, `sezione` con `brano` e
  `numeriRighe`), i modelli pronti di `tools/verifiche/packages/prove/src/compositore/PannelloExtra.tsx`, il
  piano di `tools/verifiche/packages/prove/src/PianoCartesiano.tsx` e
  `tools/verifiche/packages/prove/src/grafico.ts`
- Controllo: test di `packages/test-paper` (punti, fila B, semplificata, correzione dei tipi nuovi), e2e di
  `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Questi tipi servono a materie intere (economia aziendale,
lingue, italiano, matematica): senza, quei docenti restano sul vecchio strumento.

Fatto quando:

1. **Tabella da completare**: righe e colonne, celle date o da scrivere, con i modelli pronti del vecchio
   (mastrino, prima nota, tabella di valori, coniugazione, vocaboli) come punto di partenza modificabile; i
   modelli sono dati, non codice fisso, e il docente ne aggiunge.
2. **Frasi** da trasformare o tradurre, con le consegne pronte e una riga per frase.
3. **Brano** nella sezione: un testo da leggere con i numeri di riga ogni cinque righe (acceso o spento).
4. **Piano cartesiano** disegnato dallo strumento (assi, griglia, scala, punti o funzioni date), vuoto per lo
   studente o con la soluzione nella chiave.
5. Tipi nuovi aggiunti in fondo a `EXERCISE_KINDS` (i valori si aggiungono, non si cambiano), con migrazione.
