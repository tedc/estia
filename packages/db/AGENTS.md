# packages/db (L1)

Schema Drizzle, migrazioni SQL, isolamento tra scuole. Leggi `docs/rules/database.md` prima di
toccare qualsiasi cosa qui.

- `src/tenant.ts` › `withTenant()`: l'unico modo di toccare dati di una scuola.
- `src/test-guard.ts` › `assertTestDatabase()`: chiamala in ogni suite che usa un database.
- `drizzle/`: migrazioni. `0001_rls.sql` è il modello per policy e grant.
- `src/schema/columns.ts`: `tenantColumns()`, `tenantKey()`, `sameSchool()`, `cancellationColumns()`.
  Ogni tabella nuova parte da qui.
- `src/core-model.test.ts`: fallisce se una tabella non ha la RLS; i casi specifici vanno qui.
- `test/`: database di test ricostruito a ogni esecuzione e `seedSchool()` per i dati di prova.

Mai `drizzle-kit push`, mai database ombra, mai modificare una migrazione già unita.
Ricetta: `docs/contributing.md` › Aggiungere una tabella con dati di scuola.
