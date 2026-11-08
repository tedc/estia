# PERS-13 — Presenze del personale ATA: orario, timbrature, straordinari

- Priorità: P2
- Area: Segreteria digitale › Personale
- Livello: difficile (migrazione, dati personali)
- Chi: Claude (8/11)
- File: un modulo nuovo `staff-attendance` in `apps/api/src`; schermate in `apps/web/src/app/(app)/segreteria/`
  e nello sportello `apps/web/src/app/(app)/personale/page.tsx`
- Esempio: la banca delle ore dei permessi brevi (`hour_bank_entries`, PERS-6)
- Controllo: i test del modulo, poi `pnpm check`
- Fatto quando: il DSGA definisce l'orario di servizio per persona (turni e rientri); le
  timbrature arrivano da un file del rilevatore o da un'API (driver come per pagoPA) o si correggono
  a mano con motivo; il registro calcola ritardi, straordinari e recuperi nella banca delle ore; la
  persona vede il suo riepilogo mensile e chiede il recupero dallo sportello

Da verificare: formati dei rilevatori più diffusi nelle scuole.

Fatto il 8/11: modulo `staff-attendance` (orario di servizio a turni e rientri, badge, timbrature dal foglio firme, dal file o dall’API del rilevatore o a mano con motivo, mese calcolato con `attendanceDay`, chiusura nella banca delle ore, riposo compensativo dallo sportello); la scuola sceglie foglio, rilevatore o entrambi, franchigia, straordinario e chiusure libere (`GET`/`POST /school/staff-attendance-settings`); schermata `/segreteria/presenze` e blocco «Le mie presenze» nello sportello. Migrazione da generare (INTEGRATION-NOTES.md); formati dei rilevatori ancora da verificare.
