# REG-1 — Ora effettiva e autorizzazione obbligatorie per ritardi e uscite

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/register/register.service.ts`, `packages/contracts/src/register.ts`
- Esempio: `apps/api/src/register/attendance-times.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register`, poi `pnpm check`
- Fatto quando: quando la webapp li invia, un ritardo o un'uscita senza `clockTime` o senza
  autorizzazione è rifiutato, provato in e2e (senza rompere i client che non li mandano: decisione
  in `docs/decisions.md`)
