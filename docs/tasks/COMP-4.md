# COMP-4 — Rendiconto precompilato con le ore che il registro conosce

- Priorità: P2
- Area: Segreteria digitale › Compensi accessori
- Livello: media
- Chi: —
- File: `apps/api/src/compensation/reports.service.ts`, `apps/web/src/components/appointments.tsx`
- Esempio: gli incontri dei corsi di recupero (`apps/api/src/support/`), le ore PCTO
  (`apps/api/src/mandatory-hours/`), le supplenze coperte (`apps/api/src/cover/`)
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: aprendo «Rendiconta» il docente trova le ore già proposte da ciò che il registro sa
  (incontri tenuti dei corsi e degli sportelli, ore PCTO da tutor, ore eccedenti di supplenza) con
  l'elenco delle date, e le può correggere; un endpoint `GET appointments/:id/suggested-report`
  restituisce ore e righe; nessuna regola nella web

Il rendiconto c'è (COMP-3, `appointment_reports`): oggi le ore si scrivono a mano. Come collegare una
nomina alle sue attività (per tipo di incarico, per gruppo di recupero, per classe) è da decidere
nella scheda; **Da verificare** con un DS quali attività si pagano a ore dal fondo.
