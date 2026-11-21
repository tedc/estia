# TOOL-31 — «Verifica»: la prova alla LIM

- Priorità: P2
- Area: Strumenti separati › Verifica
- Modo: entrambi
- Livello: media
- Chi: —
- File: `apps/verifica/src/app/` (una vista nuova), `packages/test-paper/src/versions.ts`,
  `apps/verifica/src/components/rich-text.tsx`, `apps/verifica/src/components/exercise-panel.tsx` (riga 224:
  dice già al docente di mostrare le opzioni «alla LIM»)
- Esempio: `tools/verifiche/apps/web/src/components/Lim.tsx` (le figure in grande) e
  `tools/verifiche/apps/web/src/components/LimDomande.tsx` (una domanda alla volta)
- Controllo: test di `apps/verifica`, e2e (apre la vista, avanti e indietro da tastiera, esce con Esc), poi
  `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Con «Solo le lettere» le opzioni si mostrano alla LIM, ma lo
strumento non ha una vista per farlo.

Fatto quando:

1. **Figure alla LIM**: le figure e le opzioni con le lettere degli esercizi, a schermo intero, nell'ordine del
   docente (le lettere sono quelle del foglio di ogni fila, TOOL-16), senza le soluzioni.
2. **Domande una alla volta**: avanti e indietro con le frecce, testo grande, formule e immagini come sul foglio.
3. Contrasto e dimensioni leggibili da lontano; si esce con Esc; nessun dato degli studenti sullo schermo.
