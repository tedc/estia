# WEBAPI-13 — verbale delle sedute diviso per punto all'ordine del giorno

- Priorità: P1
- Area: API per la webapp
- Livello: media
- Chi: —
- File: `apps/api/src/bodies`
- Esempio: un endpoint simile nello stesso modulo
- Controllo: `pnpm check`
- Fatto quando: la webapp usa l'endpoint al posto del ripiego, con un test e2e o di API


verbale per punto (`POST /body-meetings/:id/minutes` con `points: [{ agendaItemId, text }]`): oggi il verbale è un testo unico e la web lo divide con un titolo per punto (`apps/web/src/lib/minutes.ts`); un verbale scritto da un altro client senza quei titoli finisce tutto nel primo punto.
