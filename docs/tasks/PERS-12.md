# PERS-12 — Decreti di assenza e conteggi per tipo di contratto

- Priorità: P1
- Area: Segreteria digitale › Personale
- Livello: difficile (regole di legge e del CCNL)
- Chi: —
- File: `packages/domain/src/staff-requests.ts`, `apps/api/src/staff-requests/`
- Esempio: i limiti del CCNL come parametri (`/school/staff-leave-settings`, PERS-3) e il saldo
  (`GET /staff-requests/balance`, PERS-4)
- Controllo: `pnpm --filter @registro/domain test`, i test di `staff-requests`, poi `pnpm check`
- Fatto quando: per ogni assenza accolta la segreteria produce il decreto (PDF protocollato in
  uscita, nel fascicolo); i conteggi tengono conto del tipo di rapporto: periodo di comporto della
  malattia nel triennio, giorni con trattenuta, assenze che riducono le ferie o l'anzianità; il saldo
  di ogni persona li mostra

Da verificare con un DSGA: comporto e trattenute per tempo indeterminato e determinato, quali
assenze riducono ferie e anzianità. Ogni regola in `packages/domain` con il riferimento normativo.

Fatto il 8/11: regole in `packages/domain/src/staff-absences.ts` (comporto e fasce di retribuzione per tempo indeterminato, determinato e supplenza breve; primi giorni trattenuti; tipi non retribuiti o che riducono ferie e anzianità), parametri in `/school/staff-absence-settings` con il blocco in «Parametri», saldo con i conteggi (`absences` di `GET /staff-requests/balance`) in `/personale` e nel fascicolo, decreto PDF protocollato in uscita e nel fascicolo (`staff_decrees`, `POST /staff-requests/:id/decree`), da emettere in `/segreteria/personale`. Migrazione e «Da verificare» nelle note di integrazione.
