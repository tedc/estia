# TOOL-43 — «Supplenze»: assenze e uscite su più giorni, e il calendario del mese

- Priorità: P1 (dentro il registro prima: decisione 2026-11-21)
- Area: Strumenti separati › Supplenze
- Modo: entrambi (prima il cruscotto del registro, poi lo strumento)
- Livello: difficile (nel registro tocca atti: assenze annullate con motivo)
- Chi: —
- File: nel registro il cruscotto `apps/web/src/app/(app)/segreteria/supplenze/page.tsx`, le assenze
  `apps/api/src/cover/cover.service.ts` e `packages/db/src/schema/staff.ts` (`staff_absences`); nello strumento
  `apps/supplenze/src/work.ts` (`setAbsence`, `removeAbsence` riga 148: toglie anche le scelte,
  `setClassAway`), `apps/supplenze/src/app/dashboard.tsx` (solo lo `Stepper`, nessuna scelta della data),
  `apps/supplenze/src/school.ts` (`assenze` e `classiFuori` del JSON: date ISO, niente intervalli),
  `apps/supplenze/src/day.ts`
- Esempio: nel vecchio strumento, teachers-table: src/eventi.js (`togliGiorno`, `eventiDel`, `perOra`,
  `settimaneDelMese`, `supplenzeDel`, `daRiga`, `dataISO`, `oreDaTesto`) e src/app.js (`sezioneEventi`,
  `rigaEvento`, `moduloEvento`, `nonPiuAssente`, `vistaMese`, `apriMese`), solo il codice
- Controllo: e2e dell'API in `apps/api/src/cover/` (un giorno tolto da un'assenza di più giorni, annullata con
  motivo, in `audit_log`), test della web sul calendario, test di `apps/supplenze` (periodo spezzato da un
  giorno tolto, scelte che tornano, date italiane), e2e `apps/supplenze/e2e/alone.e2e.ts`, poi `pnpm check`

Dal confronto con il vecchio strumento del 21/11. **Prima dentro il registro** (decisione 2026-11-21): le
assenze del personale nel registro hanno già un periodo (`starts_on`, `ends_on` di `staff_absences` in
`packages/db/src/schema/staff.ts`) e sono atti che si annullano, non si cancellano; mancano nel cruscotto
`/segreteria/supplenze` la scelta della data, il calendario del mese e il «solo quel giorno». Poi lo strumento da
solo, dove le assenze sono dati del suo file.

Fatto quando:

Nel registro (prima):

1. **Calendario del mese** nel cruscotto: per ogni giorno le classi fuori e i docenti assenti dal registro; un
   tocco apre il giorno; una scelta della data con `DateField`.
2. **Solo quel giorno**: togliere un giorno da un'assenza di più giorni non la riscrive; la si annulla con motivo
   e se ne registrano le parti che restano (o un'eccezione del giorno), in `audit_log` (regola d'oro 2).
3. Le supplenze già nominate sulle ore di un'assenza annullata restano atti e si annullano a parte, con il
   cruscotto che lo segnala.

Nello strumento da solo (dopo):

4. **Assenze e classi fuori per un periodo** (dal… al…, alcune ore), con «Modifica», «Cancella» (tutto il
   periodo, con conferma accessibile) e ✕ (solo quel giorno: il periodo si spezza in due).
5. **Calendario del mese**, lo stesso componente del registro: per ogni giorno le classi fuori e i docenti
   assenti; un tocco apre il giorno. Una scelta della data con `DateField` oltre allo `Stepper`.
6. **Le scelte restano**: togliere un'assenza nasconde le supplenze scelte su quelle ore, non le cancella;
   rimettendo l'assenza tornano (come `supplenzeDel` del vecchio).
7. Il JSON accetta anche date italiane («21/11/2026»), intervalli e ore come «9-11», e il file passa a una
   versione nuova con la migrazione.
