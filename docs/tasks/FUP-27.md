# FUP-27 — Notifiche al personale: richieste delle famiglie, rinunce, prenotazioni, sportello

- Priorità: P2
- Area: Notifiche
- Livello: media
- Chi: —
- File: `apps/api/src/family-requests/family-requests.service.ts`, `apps/api/src/support/recovery-opt-out.service.ts`, `apps/api/src/resources/resources.service.ts`, `apps/api/src/staff-requests/staff-requests.service.ts`, `packages/domain/src/vocabulary.ts` (`NOTIFICATION_KINDS`), `apps/api/src/school-settings/criteria.ts`
- Esempio: il tipo `staff_request` di PERS-1 in `apps/api/src/staff-requests/staff-requests.service.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La segreteria riceve una notifica, con solo l'id, per una richiesta di permesso o uscita di una famiglia (HYB-5) e per una rinuncia al corso (REC-2). Chi approva una risorsa, e chi l'ha chiesta, sanno di richieste, approvazioni e rifiuti di prenotazione (RES-1). Due scelte della scuola in più per lo sportello (PERS-1): avvisare il DSGA delle decisioni sui docenti e avvisare chi decide quando il richiedente ritira la domanda, all'inizio no.

Aperto da HYB-5, REC-2, RES-1, PERS-1 (8-9/11).
