# FUP-60 — Deleghe e uscite ibride: delega scelta, vecchia rotta, maggiorenne

- Priorità: P2
- Area: Flussi ibridi (HYB-5)
- Livello: media
- Chi: —
- File: `apps/api/src/family-requests/family-requests.service.ts`, `apps/api/src/families/families.service.ts`, `apps/web/src/app/(app)/famiglia/[sid]/permessi`, `packages/domain/src/family-requests.ts`
- Esempio: `family-act-settings` e `apps/api/src/family-requests/family-acts.ts`
- Controllo: test del dominio con la scelta come parametro, un e2e dell'API che cambia la scelta e ne vede l'effetto, poi `pnpm check`
- Fatto quando: Dal riquadro delle uscite si sceglie il delegato che ritira. `POST students/:id/pickup-delegations` rispetta la scelta «solo carta», con un codice stabile. Un'uscita chiesta dallo studente maggiorenne ha un tipo di richiesta proprio, non `guardian_request`, in modo additivo.

Aperto da HYB-5 (9/11).
