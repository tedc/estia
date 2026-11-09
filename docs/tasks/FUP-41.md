# FUP-41 — Lezioni contemporanee: gruppi di compresenza e religione nelle prime o ultime ore

- Priorità: P2
- Area: Orario (ORA-6)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/timetable-solver.ts`, `apps/api/src/timetable-planning/timetable-planning.service.ts`, `apps/web/src/app/(app)/segreteria/orario/generatore/parallel-sets-block.tsx`, `packages/domain/src/timetable-drafts.ts`
- Esempio: `parallel_codocent` e `timetable_parallel_sets`
- Controllo: test del motore su casi piccoli, un e2e dell'API, poi `pnpm check`
- Fatto quando: Una cattedra in compresenza può stare in un gruppo; i gruppi accettano lezioni con ore settimanali diverse; una lezione unita ha più aule per ora e usa il massimo giornaliero più stretto dei suoi blocchi; il dialogo filtra per classe. Due scelte della scuola: spegnere la regola «stesso gruppo e materia sempre insieme» (all'inizio accesa) e mettere religione nelle prime o ultime ore (all'inizio nessun vincolo).

Aperto da ORA-6 (8/11).
