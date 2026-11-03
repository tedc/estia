# COMP-3 — Rendiconto delle attività e liquidazione dei compensi

- Priorità: P1
- Area: Segreteria digitale › Compensi accessori
- Livello: difficile
- Chi: —
- File: il modulo `compensation`
- Esempio: le ore eccedenti (PERS-14) e gli incontri dei corsi di recupero (`apps/api/src/support/`)
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: a fine anno ogni docente compila la dichiarazione delle attività svolte per ogni
  nomina, con le ore già precompilate da ciò che il registro sa (ore dei corsi, sportelli, tutoraggio
  PCTO, ore eccedenti); il DS la verifica; il DSGA ottiene il prospetto di liquidazione per persona e
  voce, nei limiti del budget, e lo esporta per il cedolino unico (formato in INT-1); il pagamento,
  quando avviene, si registra e chiude la nomina

Le nomine ci sono (COMP-2, `staff_appointments`, `apps/api/src/compensation/appointments.service.ts`):
il rendiconto parte dalle nomine accettate e non revocate; il liquidato si aggiunge alla risposta di
`GET compensation` come campo nuovo (`paidCents`).
