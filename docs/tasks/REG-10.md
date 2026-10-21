# REG-10 — Provvedimenti: comunicazione alla famiglia ed effetto sulla frequenza

- Priorità: P1
- Area: Registro di classe
- Livello: media
- Chi: —
- File: `apps/api/src/discipline/discipline.service.ts`, `apps/api/src/common/notify.ts`
- Esempio: la notifica di una nota in `apps/api/src/register/register.service.ts`
- Controllo: `pnpm --filter @registro/api exec vitest run src/discipline`, poi `pnpm check`
- Fatto quando: un test e2e prova che un provvedimento crea la notifica alla famiglia e che i giorni
  di allontanamento compaiono nell'appello senza contare come assenze ingiustificate
