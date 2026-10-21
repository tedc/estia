# SEG-2 — Email di attivazione per i docenti importati senza password

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `apps/api/src/secretariat/secretariat.service.ts`, `apps/api/src/auth/accounts.ts`
- Esempio: `apps/api/src/common/notify.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/secretariat src/auth`, poi `pnpm check`
- Fatto quando: un test e2e prova che un docente importato riceve in coda un invito con un token
  monouso a scadenza con cui sceglie la password
