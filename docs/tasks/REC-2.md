# REC-2 — Comunicazione formale di non avvalimento dei corsi di recupero

- Priorità: P1
- Area: Scrutini e recupero
- Livello: media
- Chi: —
- File: `apps/api/src/support/support.service.ts`
- Esempio: i moduli in `apps/api/src/consents/consents.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/support`, poi `pnpm check`
- Fatto quando: un test e2e prova che la famiglia di uno studente con carenza dichiara una volta di
  non avvalersi del corso (O.M. 92/2007, art. 7) e che la scuola lo vede nei candidati
