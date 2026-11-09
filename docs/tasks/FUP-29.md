# FUP-29 — Giudizio di religione nella pagella e obbligo alla chiusura

- Priorità: P1
- Area: Scrutini (SCR-2)
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny/outcomes.service.ts`, `apps/api/src/scrutiny/report-card-pdf.ts`, `apps/api/src/scrutiny/scrutiny.service.ts`, `packages/contracts/src/scrutiny.ts`, `apps/api/src/school-settings/criteria.ts` (`RELIGION_JUDGEMENTS`), `apps/web/src/components/report-card.tsx`
- Esempio: `absentMinutes` aggiunto alla pagella da REG-9
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La pagella e il suo PDF mostrano il giudizio di religione o dell'attività alternativa; una voce di `RELIGION_JUDGEMENTS` dice se la chiusura dello scrutinio lo richiede (all'inizio no). In `apps/api/src/scrutiny/scrutiny.service.ts` il controllo del docente titolare viene **prima** del 422 `religion_judgement_not_applicable`: oggi un supplente di passaggio impara dalla risposta chi non si avvale né di religione né dell'alternativa (GDPR art. 9); un e2e lo verifica.

Aperto da SCR-2 (8/11).
