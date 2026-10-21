# WEBAPI-17 — moduli e consensi di uno studente per la segreteria

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/consents`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


moduli e consensi di uno studente (`GET /students/:id/consent-requests`, con modulo, risposta, chi ha risposto e quando) e l’elenco dei moduli della scuola (`GET /consent-forms`): oggi la scheda della segreteria mostra solo le autorizzazioni alle uscite della classe, e nessuna pagina può elencare i moduli per vederne lo stato.
