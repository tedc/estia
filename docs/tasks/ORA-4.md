# ORA-4 — Schermata del generatore: bozza, ritocchi, pubblicazione

- Priorità: P1
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/orario/` e un componente della griglia
- Esempio: `apps/web/src/components/timetable-grid.tsx`
- Controllo: e2e con `expectAccessible`, poi `pnpm check`
- Fatto quando: la presidenza imposta la settimana e il profilo, avvia la generazione, vede la bozza
  per classe, per docente e per aula con i problemi spiegati («Il prof. X ha 20 ore ma il lunedì non
  c'è: restano 18 ore utili»), sposta un'ora con il controllo dei vincoli, rigenera tenendo ferme le
  ore bloccate, e **pubblica** dalla data scelta: l'orario vecchio si chiude, il nuovo si scrive in
  `timetable_entries`
