# TOOL-25 — «Verifica»: griglie di valutazione per criteri

- Priorità: P1
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: difficile
- Chi: —
- File: `packages/test-paper/src/grading.ts` (`GradingGrid`: lineare o a fasce, senza criteri),
  `packages/test-paper/src/correction.ts`, `apps/verifica/src/components/grid-editor.tsx`,
  `apps/verifica/src/components/correct-view.tsx`, `apps/verifica/src/components/sheet.tsx`,
  `apps/verifica/src/work.ts`
- Esempio: `tools/verifiche/packages/prove/src/regole.ts` (`grigliaSchema`), la gestione in
  `tools/verifiche/apps/web/src/components/ImpostazioniPagina.tsx` e il punteggio in
  `tools/verifiche/apps/web/src/components/Correggi.tsx`
- Controllo: test di `packages/test-paper` (punti dai livelli, voto, griglia copiata che non cambia se cambia
  quella del docente), e2e di `apps/verifica`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Per i temi, le prove orali e i compiti di realtà il docente usa
una rubrica, non i punti per esercizio. Le fasce del voto della scuola sono un'altra cosa (TOOL-10).

Fatto quando:

1. Il docente tiene le sue griglie: criteri, livelli con descrittore e punti, nome; le crea, copia, cambia.
2. Una griglia si copia nella prova (una copia: cambiare la griglia del docente non cambia le prove già fatte) e
   si stampa con il foglio o a parte.
3. In «Correggi» per ogni elaborato si sceglie il livello di ogni criterio; il punteggio va nel voto come i punti
   degli esercizi (anche insieme: esercizi più rubrica).
4. Le griglie viaggiano nella prova: da solo nel file e nell'archivio del browser e del Drive (TOOL-18), dentro
   il registro nell'archivio del registro (TOOL-48), dove le griglie del docente si salvano con le sue prove.
