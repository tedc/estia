# FUP-51 — Organigramma pubblico: coordinatori, dipartimenti e nomina collegata

- Priorità: P2
- Area: Organizzazione (ORG-2)
- Livello: media
- Chi: —
- File: `apps/api/src/organization`, `packages/db/src/schema/organization.ts`, `apps/api/src/school-settings/criteria.ts` (`PUBLIC_ORGANIGRAM`), `apps/web/e2e/organigram.e2e.ts`
- Esempio: `organigram` in `GET public/schools/:codice/transparency`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: La presidenza sceglie se pubblicare anche coordinatori di classe, dipartimenti e commissioni (all'inizio no). Ogni incarico si collega alla sua nomina di COMP-2, se esiste. L'e2e dell'organigramma conta le classi senza coordinatore.

Aperto da ORG-2 e UI-2 (8/11).
