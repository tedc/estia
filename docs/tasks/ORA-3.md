# ORA-3 — Generazione dell'orario dall'API

- Priorità: P1
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile
- Chi: —
- File: un modulo nuovo `timetable-generator` in `apps/api/src`; il worker `apps/api/src/worker/`
- Esempio: `solveTimetable` in `packages/domain/src/timetable-solver.ts`; i lavori del worker
- Controllo: i test del modulo (scuola di prova piccola), poi `pnpm check`
- Fatto quando: `POST timetable/drafts` (presidenza) prepara l'ingresso del motore dalle cattedre
  dell'anno (una cattedra curricolare = una lezione; la compresenza `lab_codocent` = una lezione
  con i due docenti e le aule del laboratorio, tolta dalle ore della curricolare; il sostegno
  escluso), lo fa girare nel worker con un seme e un numero di mosse, salva la **bozza** con le
  collocazioni, i problemi dei dati e le violazioni in italiano; `GET timetable/drafts/:id` la
  restituisce; più bozze si confrontano per i costi; nulla tocca l'orario in vigore
