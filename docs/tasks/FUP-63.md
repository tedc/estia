# FUP-63 — Foglio firme mensile e assenze a ore del personale ATA

- Priorità: P2
- Area: Personale (PERS-13)
- Livello: media
- Chi: —
- File: `apps/web/src/app/(app)/segreteria/presenze`, `apps/api/src/staff-attendance`, `packages/domain/src/staff-attendance.ts`, `apps/web/src/components/print-sheet.tsx`
- Esempio: `PrintSheet` di HYB-1
- Controllo: un e2e dell'API e un test del dominio, poi `pnpm check`
- Fatto quando: La segreteria stampa il foglio firme del mese con `PrintSheet`. Il riepilogo mensile conta le assenze a ore, oltre a quelle giornaliere.

Aperto da PERS-13 (8/11).
