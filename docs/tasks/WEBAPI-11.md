# WEBAPI-11 — componenti di un gruppo di classe

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/structure`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


componenti di un gruppo di classe (`GET /study-groups/:id/members`, con iscrizione e studente): oggi `/segreteria/gruppi` può solo aggiungere studenti, senza mostrare chi c'è già né toglierne uno (anche `POST /study-group-members/:id/end`).
