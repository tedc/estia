# PERS-13 — Presenze del personale ATA: orario, timbrature, straordinari

- Priorità: P2
- Area: Segreteria digitale › Personale
- Livello: difficile (migrazione, dati personali)
- Chi: —
- File: un modulo nuovo `staff-attendance` in `apps/api/src`; schermate in `apps/web/src/app/(app)/segreteria/`
  e nello sportello `apps/web/src/app/(app)/personale/page.tsx`
- Esempio: la banca delle ore dei permessi brevi (`hour_bank_entries`, PERS-6)
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: il DSGA definisce l'orario di servizio per persona (turni e rientri); le
  timbrature arrivano da un file del rilevatore o da un'API (driver come per pagoPA) o si correggono
  a mano con motivo; il registro calcola ritardi, straordinari e recuperi nella banca delle ore; la
  persona vede il suo riepilogo mensile e chiede il recupero dallo sportello

Da verificare: formati dei rilevatori più diffusi nelle scuole.
