# CONF-1 — Chi decide le richieste del personale

- Priorità: P1
- Area: Scelte della scuola (decisione dell'8/11: niente di fisso nel codice)
- Livello: media
- Chi: —
- File: `staffRequestDecider` e `ATA_ROLES` in `packages/domain/src/staff-requests.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`, `apps/web/src/app/(app)/segreteria/parametri`
- Esempio: i gruppi di `apps/api/src/school-settings/criteria.ts`; il cruscotto delle supplenze configurabile (`COVER` in `apps/api/src/school-settings/criteria.ts`, `rankCandidates` in `packages/domain/src/cover.ts`)
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: oggi per gli ATA decide sempre il DSGA, mentre il CCNL 2006-09 art. 13 c. 11 fa concedere le ferie ATA al DS sentito il DSGA, e la delega del DS (D.Lgs. 165/2001 art. 25 c. 5) è una scelta della scuola. Configurabili: chi decide per gli ATA (`dsga` | `principal`), per i docenti (`principal` | `deputy`), quali ruoli ATA passano dal DSGA; gruppo `STAFF_DECIDERS` con colonne su `schools`; `staffRequestDecider(roles, policy)`. Predefinito: come oggi. La presidenza la cambia da una schermata, ogni modifica finisce in `audit_log`.

Da coordinare con PERS-5 (delega al vicario, oggi in `describe.skip`).

Trovata dalla revisione dell'8/11 delle scelte della scuola fisse nel codice (`docs/decisions.md`).

Fatto l’8/11: `staffRequestDecider(roles, policy)`, gruppo `STAFF_DECIDERS` (`GET`/`POST school/staff-decider-settings`) su tre colonne di `schools`, il vicario decide su delega (`decider_role = vice_principal`), blocco «Chi decide ferie e permessi» in Parametri; lo cambia solo il dirigente (la delega è un atto suo); migrazioni 0143-0144.
