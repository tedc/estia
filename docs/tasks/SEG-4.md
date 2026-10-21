# SEG-4 — Codice fiscale dello studente aggiunto o corretto

- Priorità: P1
- Area: Segreteria
- Livello: difficile
- Chi: —
- File: `apps/api/src/people/people.controller.ts`, `apps/api/src/people/people.service.ts`
- Esempio: `packages/domain/src/tax-code.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/people src/payments`, poi `pnpm check`
- Fatto quando: un test e2e prova che la segreteria aggiunge o corregge il codice fiscale (con il
  valore vecchio in `audit_log`) e che poi l'avviso pagoPA non dà più `debtor_tax_code_missing`


**Personale e ruoli**
