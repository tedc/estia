# FUP-50 — Deleghe del dirigente: docenti individuati, vicario, gruppo del richiedente, altri poteri

- Priorità: P2
- Area: Personale (PERS-5, CONF-1)
- Livello: difficile
- Chi: —
- File: `packages/domain/src/delegations.ts`, `apps/api/src/school-settings/criteria.ts` (`DELEGATIONS`, `STAFF_DECIDERS`), `apps/api/src/principal-delegations`, `apps/web/src/components/shell.tsx`, `packages/db/src/schema/staff-requests.ts`
- Esempio: `DELEGATE_ROLES` e `isEligibleDelegate` in `packages/domain/src/delegations.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: `DELEGATE_ROLES` comprende ogni docente (art. 25 c. 5: «docenti individuati»), con la scelta di partenza invariata. Una voce di `STAFF_DECIDERS` sceglie se la scelta `deputy` richiede una delega datata in vigore (all'inizio no). Il gruppo del richiedente (docente o ATA) si salva sulla domanda alla presentazione. Si possono delegare altri poteri, con una migrazione che allarga `principal_delegations_capability_check` in modo additivo. Il menu «Ferie e permessi da decidere» appare al vicario solo se ha qualcosa da decidere. Una voce facoltativa registra «sentito il DSGA» nella decisione.

Aperto da CONF-1 e PERS-5 (8/11).
