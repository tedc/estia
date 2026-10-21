# REG-2 — Uscita anticipata collegata alla delega usata

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `packages/db/src/schema/register.ts`, `apps/api/src/register/register.service.ts`,
  `packages/contracts/src/register.ts`
- Esempio: le deleghe in `apps/api/src/families/families.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/register src/families`, poi `pnpm check`
- Fatto quando: un test e2e prova che un'uscita di un minorenne può indicare la delega usata, che
  una delega di un altro studente o scaduta è rifiutata e che il numero del documento non va in
  `audit_log`
