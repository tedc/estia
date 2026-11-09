# FUP-62 — Rilevatori delle presenze ATA: formati, driver e token

- Priorità: P2
- Area: Personale (PERS-13)
- Livello: difficile
- Chi: —
- File: `apps/api/src/staff-attendance`, `packages/domain/src/staff-attendance.ts`, `apps/api/src/client-access`
- Esempio: il driver finto di `apps/api/src/payment-gateway`
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: L'import dei rilevatori accetta le varianti più comuni (verso scritto 0/1); un driver prende le timbrature dal cloud del rilevatore; clock-ins/batch accetta un token dedicato per il rilevatore, separato dagli account personali.

Aperto da PERS-13 (8/11).
