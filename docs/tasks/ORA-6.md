# ORA-6 — Lezioni contemporanee fra classi

- Priorità: P2
- Area: Orario › Generatore (`docs/plans/2026-11-04-generatore-orario.md`)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/timetable-solver.ts`, i gruppi `study_groups`
- Esempio: lo scambio dentro la classe del motore (le mosse vanno estese a più classi insieme)
- Controllo: test del dominio, poi `pnpm check`
- Fatto quando: religione e attività alternativa, lingue a classi aperte e materie delle
  articolazioni si collocano nella **stessa ora** in tutte le classi del gruppo (una mossa sposta il
  gruppo intero), e il motore lo verifica come regola rigida
