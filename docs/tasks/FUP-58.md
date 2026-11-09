# FUP-58 — Piani: GLO, firme e avvisi

- Priorità: P2
- Area: Piani (PLAN-4, PLAN-5, PLAN-8, HYB-6)
- Livello: media
- Chi: —
- File: `apps/api/src/student-plans/plan-cycle.service.ts`, `apps/api/src/bodies/bodies.service.ts`, `packages/domain/src/student-plans.ts`, `apps/api/src/school-settings/criteria.ts` (`PLAN_SIGN_NOTICE`, `PLAN_SIGNATURES`), `apps/web/src/components/plan-view.tsx`
- Esempio: `planSignerRole` in `packages/domain/src/student-plans.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Le presenze dell'approvazione del GLO si fissano al momento dell'approvazione, non si leggono dal vivo. Il foglio stampato del GLO elenca i componenti. Lo studente maggiorenne senza account ha un segno di firma su carta. Una voce sceglie se lo studente è componente di diritto del suo GLO (all'inizio no). Una voce di `PLAN_SIGN_NOTICE` sceglie se avvisare a ogni fase o solo alla prima (all'inizio a ogni fase). Le scuole già esistenti possono aggiungere il `pfp` fra i tipi avvisati, con un aggiornamento dei dati additivo.

Aperto da PLAN-4, PLAN-5, PLAN-8, HYB-6 (9/11).
