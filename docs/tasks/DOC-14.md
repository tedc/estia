# DOC-14 — Uscite: nomina degli accompagnatori e relazione a consuntivo

- Priorità: P1
- Area: Uscite e viaggi › Documenti
- Livello: media
- Chi: —
- File: accompagnatori e impegni in `packages/db/src/schema/trips.ts` (`trip_companions`,
  `trip_companion_commitments`, `trip_companion_paper_commitments`, `trip_companion_hours`),
  `apps/api/src/trips/trip-commitments.service.ts`, l'elenco per l'agenzia
  `apps/web/src/app/(app)/uscite/trip-list-sheet.tsx`, il protocollo in `apps/api/src/protocol/register.ts`
- Esempio: l'impegno di vigilanza degli accompagnatori in registro e su carta (HYB-2)
- Controllo: e2e dell'API (nomina protocollata, accompagnatore avvisato, relazione dal modello) e della webapp
  con `expectAccessible`, poi `pnpm check`

Deciso dall'umano il 20/11: automatizzare i documenti delle uscite. Oggi la nomina degli accompagnatori arriva
per email e la relazione a consuntivo è un .docx.

Fatto quando:

1. **Nomina degli accompagnatori** come atto: generata dall'uscita approvata, va a protocollo se la scuola lo
   sceglie (valore iniziale: sì), avvisa l'accompagnatore, si stampa con l'elenco dei partecipanti per il giorno
   dell'uscita. Si annulla con motivo.
2. **Relazione a consuntivo** da un modello (valore iniziale: svolgimento, obiettivi raggiunti, problemi, costo
   effettivo), con i dati dell'uscita già messi (presenti, accompagnatori, ore). Consegna con scadenza dopo la
   data di ritorno (giorni scelti dalla scuola) e cruscotto di DOC-4.
3. **Dati di salute**: non entrano nella relazione né nell'elenco per l'agenzia. Restano separati nelle note di
   salute (`packages/db/src/schema/health.ts`, GDPR art. 9, ogni lettura registrata).
4. Le ore degli accompagnatori restano quelle di oggi (`trip_companion_hours`) e passano al rendiconto (COMP-4).
5. **Carta**: nomina e relazione si stampano; la relazione si consegna anche su carta (DOC-6), come l'impegno di
   vigilanza su carta di oggi (`trip_companion_paper_commitments`).
