# WEBAPI-14 — studenti di cui sono tutor PFI

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/student-plans`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


studenti di cui sono tutor PFI (`GET /me/pfi-tutees?schoolYearId=`): oggi `/pfi` legge gli iscritti di ogni classe e poi i tutor di ogni studente, una chiamata per studente.
