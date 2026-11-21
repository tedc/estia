# TOOL-38 — «Supplenze»: il tabellone del sostegno, plesso per plesso

- Priorità: P2 (solo da solo: decisione 2026-11-21; va dopo TOOL-36)
- Area: Strumenti separati › Supplenze
- Modo: da solo (dentro il registro il sostegno è nell'orario del registro)
- Livello: difficile
- Chi: —
- File: `apps/supplenze/src/school.ts` (oggi solo una colonna `sostegno` per riga del CSV), il lettore PDF di
  TOOL-36, `apps/supplenze/src/app/setup.tsx`
- Esempio: nel vecchio strumento, teachers-table: src/sostegno.js (`daTabellone`, `conSostegno`,
  `unisciOmonimi`) e src/app.js (`orarioDaPdf`, `apri`), solo il codice
- Controllo: test su tabelloni **inventati** (due plessi, un omonimo, una «D»), e2e
  `apps/supplenze/e2e/alone.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Va dopo TOOL-36. L'orario del sostegno arriva spesso come
tabellone PDF a parte, per plesso.

**Solo da solo** (decisione 2026-11-21): dentro il registro le ore del sostegno sono nell'orario del registro
(cattedre `support`) e non si importano.

Fatto quando:

1. Lo strumento legge il tabellone PDF del sostegno di un plesso; «D» è un'ora a disposizione.
2. Un tabellone nuovo sostituisce solo le ore del sostegno di quel plesso; un PDF nuovo dell'orario curricolare
   (TOOL-36) non cancella il sostegno già caricato.
3. Lo stesso docente scritto in due modi (omonimi, iniziali) si unisce, e lo strumento lo dice nel riepilogo
   lasciando separare a mano.
