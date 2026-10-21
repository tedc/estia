# WEBAPI-15 — indirizzo e plesso di una classe già creata

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/structure`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


cambiare indirizzo o plesso di una classe esistente (`POST /classes/:id/course`): una classe creata senza indirizzo non può diventare professionale (PFI), e la scuola di prova lo scrive direttamente nel database (`apps/web/e2e/demo-school.ts`).
