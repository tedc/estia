# WEBAPI-18 — parametri della scuola in lettura

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/calendar`, `apps/api/src/families`, `apps/api/src/messages`, `apps/api/src/deliberations`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


parametri della scuola in lettura (`GET /school/settings`: limiti delle verifiche con la delibera, regole per i maggiorenni, orari dei messaggi): oggi ci sono solo i `POST`, e `/segreteria/parametri` e «Orari dei messaggi» non possono mostrare i valori in vigore.
