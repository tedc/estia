# WEBAPI-12 — codice meccanografico della scuola per i collegamenti pubblici

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/me`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


codice meccanografico della scuola in `GET /me` (o `GET /me/school`): serve alla segreteria per aprire e copiare i collegamenti pubblici `/scuole/<codice>/albo` e `/scuole/<codice>/trasparenza`, che oggi si raggiungono solo scrivendo il codice a mano.
