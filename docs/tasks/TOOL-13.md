# TOOL-13 — «Orario»: ritocchi del generatore

- Priorità: P2
- Area: Strumenti separati › Orario
- Livello: media
- Chi: —
- File: `apps/orario/src/components/generator.tsx`, `apps/orario/src/lib/run-solver.ts`,
  `apps/orario/src/components/timetable-view.tsx`, `packages/tool-kit/src/react/save-panel.tsx`, il motore
  `packages/domain/src/timetable-solver.ts` (`onProgress`, `timeBudgetMs`), `swapHours`
- Esempio: lo scambio di due ore, che rifiuta con il motivo quando rompe una regola rigida
- Controllo: test di `apps/orario` e di `packages/tool-kit`, e2e `pnpm --filter @registro/orario e2e:alone`,
  poi `pnpm check`

Resta da TOOL-1 (chiusa il 20/11/2026):

1. «Ferma» butta via il giro: si tiene invece l'orario migliore trovato fino a quel momento.
2. Una lezione si sposta a mano in un'ora libera della classe (oggi solo scambi), con lo stesso controllo delle
   regole rigide.
3. La barra di avanzamento conta le mosse, non il tempo: con un tempo massimo breve si ferma prima del 100%.
   Deve seguire quello che finisce prima.
4. Aprire un file sopra lavoro non salvato chiede con `window.confirm` (`SavePanel` di `packages/tool-kit`): si
   usa il `Dialog` accessibile di `packages/ui`, per tutti e tre gli strumenti.
5. Le bozze mandate da «Orario» si riconoscono nell'elenco delle bozze del registro (oggi lo dice solo
   `audit_log`, `client.timetable_draft.create`).
