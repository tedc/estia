# TOOL-39 — «Supplenze»: compresenze e lezioni su più classi nell'orario dello strumento

- Priorità: P1
- Area: Strumenti separati › Supplenze
- Livello: difficile
- Chi: —
- File: `apps/supplenze/src/school.ts` (righe 98-105: `timetableClashes` sulle righe non di sostegno rifiuta
  «La classe ha già quell'ora» e un docente in due classi), `packages/domain/src/timetable.ts`
  (`timetableClashes`), `packages/domain/src/cover-day.ts`, `apps/supplenze/src/work.ts` (versione del file)
- Esempio: nel registro le compresenze ci sono già (posti `lab_codocent` delle bozze d'orario); nel vecchio
  strumento, teachers-table: src/griglia.js (prefisso «C»), src/pdf.js e src/model.js (`c.classi`,
  `tuttaFuori`), solo il codice
- Controllo: test di `apps/supplenze` (import con compresenza e con «4D-4A»), test di
  `packages/domain/src/cover-day.test.ts` (classe fuori per metà lezione articolata), poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. Oggi due docenti curricolari nella stessa classe e ora non si
possono importare, e nemmeno una lezione per più classi insieme: l'orario di molte scuole non entra. Le lezioni
contemporanee nel generatore del registro sono un'altra scheda (FUP-41).

Fatto quando:

1. Il CSV, la griglia (TOOL-37) e il PDF (TOOL-36) portano la **compresenza curricolare**: più docenti nella
   stessa classe e ora, segnati come compresenti; l'import non li rifiuta più.
2. Una **lezione su più classi** («4D-4A») si importa come una lezione con più classi; è fuori solo quando tutte
   le classi sono fuori (`tuttaFuori` del vecchio).
3. `timetableClashes` continua a rifiutare gli scontri veri (un docente in due lezioni diverse alla stessa ora).
4. Il file dello strumento passa a una versione nuova con la migrazione; i file di oggi si rileggono uguali.
5. Che cosa fa il cruscotto con queste ore è in TOOL-40.
