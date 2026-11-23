# LEZ-43 — «Lezioni»: il battito della Regia verso il muro, una Regia per canale

- Priorità: P2
- Area: Strumenti separati › Lezioni (Regia e proiezione)
- Modo: entrambi
- Livello: media
- Chi: —
- File: `packages/lesson-deck/src/presenter.ts`, `apps/lezioni/src/components/regia.tsx`, `apps/lezioni/src/components/projector.tsx`
- Esempio: il battito del muro verso la Regia (`HEARTBEAT_MS`, `SILENCE_MS`, `linkStatus`)
- Controllo: test del riduttore e un e2e da solo (`apps/lezioni/e2e/regia.alone.ts`); `pnpm check`

Dalla revisione di LEZ-8…LEZ-13 (23/11): una Regia che si chiude senza `pagehide` (un crash) lascia il muro «collegato» sull’ultima slide, perché il muro non riceve un battito dalla Regia; due Regie sullo stesso `?c=` rispondono entrambe; una seconda proiezione che si chiude fa dire «Proiettore spento» per fino a 2,5 s.

Fatto quando:

1. La Regia batte verso il muro e il muro dice «La Regia non risponde» dopo il silenzio.
2. Una Regia che trova un’altra Regia sul canale lo dice.
3. Lo stato del proiettore conta le proiezioni vive, non l’ultima che ha parlato.
