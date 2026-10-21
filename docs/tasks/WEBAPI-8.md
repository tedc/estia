# WEBAPI-8 — orario e agenda del docente su tutte le classi

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


orario e agenda del docente su tutte le classi (`GET /me/timetable`, `GET /me/agenda`); oggi la web fa una chiamata per classe
