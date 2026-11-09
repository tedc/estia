# FUP-3 — Statistiche della scuola per materia sulle assenze

- Priorità: P1
- Area: Statistiche (REG-9)
- Livello: media
- Chi: —
- File: `apps/api/src/statistics/statistics.service.ts`, `apps/api/src/statistics/statistics.controller.ts`, `apps/web/src/app/(app)/statistiche/page.tsx`, `packages/contracts/src/index.ts`
- Esempio: `GET statistics/school` e `classes/:id/subject-absences` in `apps/api/src/subject-absences/subject-absences.controller.ts`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Da `/statistiche` la presidenza vede, per materia e per classe, ore di lezione tenute, ore di assenza e quota media; un endpoint nuovo di sola lettura per la presidenza, senza dati dei singoli studenti (solo aggregati, nessun nome), filtrabile per periodo. La tabella è nella pagina, con l'esportazione CSV come le altre statistiche.

Aperto da REG-9 (8/11).
