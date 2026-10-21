# REG-16 — Letture rifiutate di note sanitarie e piani registrate

- Priorità: P1
- Area: Registro di classe
- Livello: difficile
- Chi: —
- File: `apps/api/src/safety/safety.service.ts`, `apps/api/src/student-plans/student-plans.service.ts`
- Esempio: la lettura registrata in `apps/api/src/safety/safety.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/safety src/student-plans`, poi `pnpm check`
- Fatto quando: un test e2e prova che un tentativo di lettura senza permesso di una nota sanitaria,
  di un PEI o di un PDP lascia una riga in `audit_log`
