# FUP-26 — Notifiche alle famiglie: tabellone, colloqui, comodato, richieste

- Priorità: P1
- Area: Notifiche
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts` (`publish`), `apps/api/src/meetings/meetings.service.ts`, `apps/api/src/textbooks/textbook-loans.service.ts`, `apps/api/src/family-requests/family-requests.service.ts`, `packages/domain/src/vocabulary.ts` (`NOTIFICATION_KINDS`), `packages/domain/src/notifications.ts`
- Esempio: `notify` in `apps/api/src/common/notify.ts`; il tipo `meeting` in `apps/api/src/meetings/meetings.service.ts`
- Controllo: un e2e dell'API per ciascun evento con le righe di `notification_outbox`, poi `pnpm check`
- Fatto quando: Le famiglie ricevono una notifica, con solo l'id dell'atto, quando: si pubblica il tabellone (SCR-3); il personale annulla un colloquio prenotato (HYB-10, oggi solo `dropReminders`); una domanda di comodato è decisa o un libro è in ritardo (TXT-3); una richiesta di permesso o uscita è decisa (HYB-5). Tipi nuovi in fondo a `NOTIFICATION_KINDS`, mai rinominati; le matrici delle preferenze e i test sono aggiornati.

Aperto da SCR-3, HYB-5, HYB-10, TXT-3 (8-9/11).
