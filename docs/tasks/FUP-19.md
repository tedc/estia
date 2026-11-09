# FUP-19 — Elenco delle scadenze dei piani, filtro per plesso, ora del promemoria

- Priorità: P2
- Area: Piani (PLAN-6, PLAN-8)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/parametri/plan-reminder-block.tsx`, `apps/api/src/student-plans/plan-deadlines.ts`, `apps/api/src/worker/plan-reminders.ts`, `packages/domain/src/student-plans.ts`
- Esempio: `GET /plan-deadlines` e il blocco `plan-reminder-block.tsx`
- Controllo: un e2e dell'API con due plessi e un e2e web, poi `pnpm check`
- Fatto quando: Una schermata mostra l'elenco delle scadenze aperte di `GET /plan-deadlines` a presidenza e referenti. I referenti ricevono solo i promemoria del proprio plesso. La scuola sceglie l'ora del giorno del promemoria (nuova colonna, all'inizio quella di oggi). Il PFP entra fra le scadenze dei piani.

Aperto da PLAN-6 e PLAN-8 (9/11).
