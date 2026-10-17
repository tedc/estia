# packages/contracts (L0)

Schemi zod di richieste e risposte dell'API. Li usano l'API (validazione e OpenAPI), la webapp
e, in futuro, i client generati per terzi. Dipende solo da `zod`.

- Uno schema per file d'area (`src/health.ts`), esportato da `src/index.ts`.
- Nome `<Cosa>Schema`, tipo `<Cosa>` con `z.infer`.
- Sono API pubblica: regole di compatibilità in `docs/rules/api-conventions.md`.
