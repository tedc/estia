# SEC-14 — Nessuno timbra né accredita ore per sé

- Priorità: P2
- Area: Personale › Presenze del personale
- Livello: facile
- Chi: —
- File: le timbrature e la chiusura del mese `apps/api/src/staff-attendance/staff-attendance.service.ts`
  (`createClockIn` righe 268-290, chiusura riga 474), la banca ore `apps/api/src/cover/cover.service.ts`
  (`createBankEntry` righe 274-289)
- Esempio: le richieste di riposo e del personale, che già rifiutano chi decide per sé (`own_request`)
- Controllo: e2e accanto a `apps/api/src/staff-attendance/staff-attendance.e2e.test.ts` e
  `apps/api/src/cover/cover.e2e.test.ts` (chi registra per sé riceve 400 `own_record`; con il parametro
  della scuola attivo passa), poi `pnpm check`

Dall'audit di sicurezza del 20/11 (`docs/compliance/audit-sicurezza-2026-11-20.md`, B5). Riprodotto:
la segreteria registra la propria timbratura e riceve 201. Allo stesso modo chiude il proprio mese e si
accredita ore nella banca ore, che portano a recuperi e compensi. Ogni riga ha l'autore ed è registrata,
ma nessun altro deve approvarla.

Fatto quando:

1. `createClockIn` e la chiusura del mese rifiutano `input.userId === ctx.userId`, `createBankEntry`
   rifiuta `teacherId === ctx.userId`, con il codice `own_record`.
2. La scuola può permettere l'inserimento per sé con un parametro (valore iniziale: no), un gruppo di
   `apps/api/src/school-settings/criteria.ts`, oppure lo fa passare dal flusso delle richieste con chi
   decide.
