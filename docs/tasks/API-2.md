# API-2 — Logging strutturato con id della richiesta

- Priorità: P1
- Area: Delibere
- Livello: media
- Chi: —
- File: `apps/api/src/main.ts`, `apps/api/src/common/api-exception.filter.ts`
- Esempio: la regola in `docs/rules/privacy-ai.md` (mai dati personali nei log)
- Controllo: `pnpm --filter @registro/api test`, poi `pnpm check`
- Fatto quando: ogni riga di log è JSON con id della richiesta e un test prova che corpo, email e
  nomi non finiscono nel log
