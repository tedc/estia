# AUTH-2 — SPID/CIE collegato al profilo per codice fiscale

- Priorità: P1
- Area: Accesso e identità
- Livello: difficile
- Chi: —
- File: `apps/api/src/auth/accounts.ts`, `apps/api/src/auth/auth.ts`
- Esempio: `apps/api/src/auth/auth.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: un test prova che un'identità SPID con codice fiscale trova l'utente giusto anche
  con un'email diversa, e che un codice fiscale sconosciuto non crea accessi
