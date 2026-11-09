# FUP-40 — Bozza dell'orario: uno scambio non sposta le altre aule

- Priorità: P2
- Area: Orario (ORA-4)
- Livello: media
- Chi: —
- File: `packages/domain/src/timetable-drafts.ts`, `apps/api/src/timetable-planning/drafts.service.ts`, `apps/api/src/timetable-planning/ora-4.e2e.test.ts`, `apps/web/e2e/admin.e2e.ts`
- Esempio: le ore bloccate in `packages/domain/src/timetable-drafts.ts`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Dopo «Sposta»/«Scambia» si riabbinano solo le aule delle ore toccate, non di tutta la bozza. Un e2e clicca davvero «Rigenera tenendo l'ora bloccata» e controlla che l'ora resti.

Aperto da ORA-4 (8/11).
