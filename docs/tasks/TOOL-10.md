# TOOL-10 — Le fasce del voto della scuola nel registro, lette da «Verifica»

- Priorità: P2
- Area: Strumenti separati › Verifica
- Livello: difficile
- Chi: —
- File: `apps/api/src/school-settings/criteria.ts`, `GET /client/grading` in
  `apps/api/src/client-access/client-api.service.ts`, `packages/contracts/src/client-access.ts`
  (`ClientGradingSchema`), le fasce di `packages/test-paper/src/`, la scheda «Correggi» di `apps/verifica`
- Esempio: la scala della scuola, che lo strumento già legge da `GET /client/grading`
- Controllo: test dei parametri della scuola, e2e dell'API su `/client/grading`, test di `packages/test-paper`,
  poi `pnpm check`

Resta da TOOL-4 (chiusa il 20/11/2026). Le fasce punti → voto (o la linea della sufficienza) oggi le sceglie il
docente nello strumento, con valori iniziali modificabili: il registro non le ha. È una scelta della scuola
(AGENTS.md, «Niente scelte della scuola fisse nel codice»).

Fatto quando: la scuola può salvare le sue fasce (un gruppo di `criteria.ts`, con valore iniziale e schermata in
`/segreteria/parametri`), `GET /client/grading` le dà in aggiunta (campo facoltativo, i client vecchi lo
ignorano), e «Verifica» collegata le propone al docente, che può ancora cambiarle per la sua prova.
