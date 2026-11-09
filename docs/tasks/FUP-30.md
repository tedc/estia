# FUP-30 — Ricalcolo dello scrutinio con studenti e cattedre aggiunti dopo l'apertura

- Priorità: P2
- Area: Scrutini (SCR-1)
- Livello: difficile
- Chi: —
- File: `apps/api/src/scrutiny/scrutiny.service.ts` (`recompute`), `apps/api/src/scrutiny/scr-1.e2e.test.ts`, `packages/domain/src/scrutiny.ts`
- Esempio: `recompute` con le righe bloccate `FOR UPDATE`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: Il ricalcolo aggiunge le righe degli studenti iscritti e delle cattedre aggiunte dopo l'apertura, senza toccare quelle già scritte, e dice nella risposta quante ne ha aggiunte.

Aperto da SCR-1 (8/11).
