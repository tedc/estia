# FUP-8 — Notifica alla famiglia quando una prova diventa visibile

- Priorità: P1
- Area: Verifiche (PRV-1)
- Livello: media
- Chi: —
- File: `apps/api/src/agenda/agenda.service.ts` (`releasePapers`), `apps/api/src/common/notify.ts`, `packages/domain/src/vocabulary.ts` (`NOTIFICATION_KINDS`), `packages/domain/src/notifications.ts`
- Esempio: `notify` con solo l'id dell'atto in `apps/api/src/meetings/meetings.service.ts`
- Controllo: un e2e dell'API sul rilascio con le righe di `notification_outbox`, i test delle preferenze aggiornati, poi `pnpm check`
- Fatto quando: Quando il docente mostra la prova alla classe, famiglie e studenti della classe (o del gruppo, se la verifica è di gruppo) ricevono una notifica del tipo nuovo `assessment_paper`, che porta solo l'id della verifica, e possono scegliere come riceverla nelle preferenze. Le matrici delle preferenze e i conteggi nei test sono aggiornati.

Aperto da PRV-1 (8/11): il rilascio non notifica nessuno.
