# TOOL-24 — «Verifica»: PDP e semplificata decise dal docente, non fisse nel codice

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/versions.ts` (`SIMPLIFIED_OPTIONS = 3`, riga 56; `buildVersion` con
  `omitInSimplified`; la banca di parole forzata nella semplificata, righe 169-176), `packages/test-paper/src/model.ts`,
  `packages/test-paper/src/points.ts`, `packages/test-paper/src/correction.ts`,
  `apps/verifica/src/components/exercise-panel.tsx`, `apps/verifica/src/components/correct-view.tsx`
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (`facoltativo`, `avvisoFacoltativi`, `totaleRidotto`,
  `nascostaSemplificata`, `toltiSemplificataSchema`, `senzaTolti`) e il totale «Prova ridotta (PDP)» di
  `tools/verifiche/apps/web/src/components/Correggi.tsx`
- Controllo: test di `packages/test-paper` (totale ridotto, semplificata con le parti tolte dal docente, fila B
  della semplificata), e2e di `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. **`SIMPLIFIED_OPTIONS = 3` va contro la regola «niente scelte
della scuola fisse nel codice»** (AGENTS.md › Convenzioni): quante opzioni lasciare, e quali, lo decide il
docente per quella classe, e il vecchio strumento glielo lasciava fare parte per parte. Anche la banca di parole
sempre accesa nella semplificata è una scelta fissa.

Fatto quando:

1. **Facoltativo** (riduzione prevista dal PDP): l'esercizio esce con la scritta «(facoltativo)» in chiaro
   (niente segni piccoli), in testa al foglio un avviso che il docente può cambiare, e il **totale ridotto**
   calcolato; in «Correggi» si sceglie «Prova ridotta (PDP)» per l'elaborato e il voto si calcola sul totale
   ridotto.
2. **Semplificata parte per parte**: il docente sceglie che cosa togliere in ogni esercizio (opzioni,
   affermazioni, voci, distrattori, frasi, righe della tabella, figura, parte scritta), con la risposta giusta
   che non si può togliere. `SIMPLIFIED_OPTIONS` resta solo come valore iniziale di una regola del docente
   («lascia N opzioni»), modificabile nella prova; lo stesso per la banca di parole.
3. **Titolo di sezione** nascosto nella semplificata da solo, senza togliere gli esercizi.
4. Con «Solo le lettere» le opzioni non si tolgono (TOOL-16).
