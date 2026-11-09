# FUP-48 — Allegati delle domande del personale: dopo la decisione, ufficio, delega scaduta

- Priorità: P2
- Area: Personale (PERS-2)
- Livello: media
- Chi: —
- File: `apps/api/src/staff-requests/decider.ts`, `apps/api/src/attachments`, `apps/api/src/school-settings/criteria.ts` (`STAFF_LEAVE`), `packages/domain/src/staff-requests.ts`
- Esempio: `decisionGroundOf` in `apps/api/src/staff-requests/decider.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Due voci di `STAFF_LEAVE`: allegare anche dopo la decisione, come il CCNL ammette per alcuni permessi (all'inizio solo prima); l'ufficio del personale legge gli allegati (all'inizio no). Chi ha deciso con una delega poi scaduta continua a leggere gli allegati di quella domanda.

Aperto da PERS-2 (8/11).
