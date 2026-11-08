# PERS-14 — Ore eccedenti e attività aggiuntive

- Priorità: P1
- Area: Segreteria digitale › Personale (prepara i compensi, `COMP-*`)
- Livello: media
- Chi: —
- File: `apps/api/src/substitutions/`, `apps/api/src/support/`, un endpoint di riepilogo nel modulo `staff-records`
- Esempio: le supplenze interne (`apps/api/src/substitutions/`) e gli incontri dei corsi di recupero
  (`apps/api/src/support/`)
- Controllo: i test dei moduli, poi `pnpm check`
- Fatto quando: per ogni docente e ogni mese il registro somma, senza che nessuno le ribatta, le ore
  eccedenti delle supplenze firmate (non quelle a recupero) e le ore dei corsi e degli sportelli; la
  segreteria le vede per persona e le esporta; le ore annullate non contano

Fatto il 8/11: `extraHoursByMonth` nel dominio con la regola della scuola (`GET /school/extra-hours-settings`: tipi di corso, ora o minuti per supplenza), `GET staff-extra-hours` e `/csv` nel modulo `staff-records`, schermata `/segreteria/personale/ore-eccedenti`. Migrazione: due colonne su `schools` (vedi le note di integrazione).
