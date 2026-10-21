# REG-3 — Correzione tracciata degli argomenti di lezione

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `docs/data-model.md`, `apps/api/src/register/register.service.ts`
- Esempio: `apps/api/src/register/cancellation.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md` (da valutare con l'uso); se sì, un test e2e prova
  che l'argomento si corregge entro la giornata con la versione precedente conservata
