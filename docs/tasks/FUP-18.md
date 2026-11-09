# FUP-18 — Promemoria dei provvedimenti senza presa visione

- Priorità: P2
- Area: Disciplina (HYB-8)
- Livello: media
- Chi: —
- File: `apps/api/src/discipline/discipline.service.ts`, `apps/api/src/worker`, `apps/api/src/school-settings/criteria.ts` (`DISCIPLINE_PAPER`), `packages/domain/src/discipline-paper.ts`
- Esempio: `apps/api/src/worker/plan-reminders.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Il worker ricorda, dopo i giorni scelti dalla scuola (nuova voce di `DISCIPLINE_PAPER`, all'inizio spento), alla famiglia un provvedimento senza presa visione e alla segreteria una lettera senza ricevuta, una volta per provvedimento, senza contenuti nella notifica. La lettera dichiara i giorni previsti per il ricorso, presi dal parametro. Una voce sceglie se lo studente minorenne può confermare la presa visione per la famiglia (all'inizio no).

Aperto da HYB-8 (9/11).
