# TOOL-43 — «Supplenze»: assenze e uscite su più giorni, e il calendario del mese

- Priorità: P2
- Area: Strumenti separati › Supplenze
- Livello: media
- Chi: —
- File: `apps/supplenze/src/work.ts` (`setAbsence`, `removeAbsence` riga 148: toglie anche le scelte,
  `setClassAway`), `apps/supplenze/src/app/dashboard.tsx` (solo lo `Stepper`, nessuna scelta della data),
  `apps/supplenze/src/school.ts` (`assenze` e `classiFuori` del JSON: date ISO, niente intervalli),
  `apps/supplenze/src/day.ts`
- Esempio: nel vecchio strumento, teachers-table: src/eventi.js (`togliGiorno`, `eventiDel`, `perOra`,
  `settimaneDelMese`, `supplenzeDel`, `daRiga`, `dataISO`, `oreDaTesto`) e src/app.js (`sezioneEventi`,
  `rigaEvento`, `moduloEvento`, `nonPiuAssente`, `vistaMese`, `apriMese`), solo il codice
- Controllo: test di `apps/supplenze` (periodo spezzato da un giorno tolto, scelte che tornano, date italiane),
  e2e `apps/supplenze/e2e/alone.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11.

Fatto quando:

1. **Assenze e classi fuori per un periodo** (dal… al…, alcune ore), con «Modifica», «Cancella» (tutto il
   periodo, con conferma accessibile) e ✕ (solo quel giorno: il periodo si spezza in due).
2. **Calendario del mese**: per ogni giorno le classi fuori e i docenti assenti; un tocco apre il giorno. Una
   scelta della data con `DateField` oltre allo `Stepper`.
3. **Le scelte restano**: togliere un'assenza nasconde le supplenze scelte su quelle ore, non le cancella;
   rimettendo l'assenza tornano (come `supplenzeDel` del vecchio).
4. Il JSON accetta anche date italiane («21/11/2026»), intervalli e ore come «9-11», e il file passa a una
   versione nuova con la migrazione.
