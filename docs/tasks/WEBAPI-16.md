# WEBAPI-16 — pagelle di uno studente per la famiglia

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/scrutiny`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


pagelle di uno studente (`GET /students/:id/report-cards`: gli scrutini chiusi con il periodo e l’id per `GET /scrutinies/:id/report-cards/:studentId`): la famiglia non può leggere `GET /classes/:id/scrutinies` (`not_your_class`), quindi `/famiglia/[sid]/pagelle` non sa quali pagelle aprire. Sblocca SCR-W18.
