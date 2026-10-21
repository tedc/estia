# AUTH-5 — Token di sessione nel corpo della risposta di login

- Priorità: P1
- Area: Accesso e identità
- Livello: difficile
- Chi: —
- File: `apps/api/src/auth/routes.ts`, `apps/web/src/lib/api.ts`
- Esempio: `apps/api/src/auth/sign-in.e2e.test.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/auth`, poi `pnpm check`
- Fatto quando: decisione in `docs/decisions.md`; se si toglie, un test e2e prova che il browser
  riceve solo il cookie e che i client non browser hanno ancora un modo documentato
