# TOOL-1 — «Orario»: il generatore da solo o con il registro

- Priorità: P1
- Area: Strumenti separati (`docs/plans/2026-11-18-strumenti-separati.md`)
- Livello: difficile
- Chi: —
- File: il motore `packages/domain/src/timetable-solver.ts` (con `timetable-planning.ts` e `timetable-wishes.ts`); l'app nuova apps/orario (nuova); nel registro `/segreteria/orario/generatore` e le rotte `/client/…`
- Esempio: il generatore del registro e l'import ed export di ORA-7 (`docs/tasks/ORA-7.md`)
- Controllo: test di dominio sul giro file → orario → file con dati inventati, e2e dell'app da sola e collegata, poi `pnpm check`

Fatto quando: chiunque apre apps/orario (nuova) senza un account: inserisce o **importa** classi, docenti,
materie, cattedre, desiderata e vincoli (JSON con versione e i fogli di ORA-7), genera nel browser (in un
worker, senza bloccare la pagina), ritocca a mano, blocca ore e **esporta**. Con il registro legge i dati
e manda una **bozza**: l'orario diventa vigente solo quando la presidenza lo approva nel registro. Il
motore è uno: l'app e `/segreteria/orario/generatore` chiamano le stesse funzioni.
