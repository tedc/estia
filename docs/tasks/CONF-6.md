# CONF-6 — Accompagnatori in più per gli studenti con disabilità nelle uscite

- Priorità: P2
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: facile
- Chi: —
- File: `checkTripApproval` in `packages/domain/src/trips.ts`, `apps/api/src/trips/trips.service.ts`, gruppo `ORGANISATION` di `criteria.ts`, `apps/web/src/app/(app)/segreteria/parametri`
- Esempio: `students_per_companion`, già della scuola; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi un accompagnatore in più per ogni studente con PEI, e il codice stesso dice «da verificare»: la C.M. 291/1992 art. 8.2 chiede di designare un accompagnatore qualificato, non un rapporto fisso. Colonna `schools.trip_disability_companion_ratio` (studenti con disabilità per accompagnatore in più; vuota = nessuno in più automatico) nel gruppo `ORGANISATION`, passata in `ApprovalDraft`. Predefinito: 1. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Poi, se serve, una deroga per uscita decisa dalla presidenza.

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto il 8/11: `schools.trip_disability_companion_ratio` (default 1, vuoto = nessuno in automatico) in `organisation-settings`, passata a `checkTripApproval`; blocco «Uscite didattiche» in `/segreteria/parametri`. La deroga per uscita resta aperta.
