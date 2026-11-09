# FUP-28 — Notifiche dei desiderata e dell'orario pubblicato

- Priorità: P2
- Area: Orario (ORA-5)
- Livello: media
- Chi: —
- File: `apps/api/src/timetable-planning/wishes.service.ts`, `apps/api/src/timetable-planning/drafts.service.ts`, `apps/api/src/worker`, `packages/domain/src/vocabulary.ts` (`NOTIFICATION_KINDS`)
- Esempio: `apps/api/src/worker/plan-reminders.ts`
- Controllo: un e2e dell'API con la finestra aperta e con la pubblicazione, poi `pnpm check`
- Fatto quando: I docenti ricevono una notifica quando si apre e quando sta per chiudersi la finestra dei desiderata, e quando l'orario è pubblicato, con la scelta della scuola se mandarle (all'inizio sì per la pubblicazione, no per l'apertura).

Aperto da ORA-5 (8/11).
