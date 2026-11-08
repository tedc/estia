# Integration notes — CONF-7 (giorni di pubblicazione all'albo per tipo di atto)

Branch card/conf-7. No migration was generated (no `packages/db/drizzle/` file): the
integrator generates it from the Drizzle schema change in `packages/db/src/schema/schools.ts`.

## SQL needed (one migration, additive)

```sql
-- Days an act stays on the albo by kind (regulation of the school's albo), e.g. {"call": 30}.
-- A kind not set reads as DEFAULT_PUBLICATION_DAYS of the domain (15): no backfill needed.
ALTER TABLE "schools" ADD COLUMN "albo_publication_days" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
GRANT UPDATE (albo_publication_days) ON schools TO registro_app;
```

No new table, so no `registro_enable_tenant_rls` call: `schools` already has its RLS and
`registro_app` already has `SELECT` on it. The API writes the column only through
`SchoolSettingsService.updateCriteria` (group `ALBO`, audit action `school.albo_settings`).

Then run `pnpm --filter @registro/api test` with the test database: the new e2e is
`apps/api/src/albo/albo-settings.e2e.test.ts` (also re-run `albo.e2e.test.ts`: the period is
now computed inside the transaction). Web e2e: new test in `apps/web/e2e/admin.e2e.ts`
(«albo: la presidenza sceglie i giorni di pubblicazione per tipo di atto»).

## docs/decisions.md

```markdown
### 2026-11-08 — Giorni di pubblicazione all'albo: li sceglie la scuola, per tipo di atto (CONF-7)

Il regolamento dell'albo di ogni scuola fissa per quanti giorni resta pubblicato un atto, e può
distinguere bandi, graduatorie, decreti. Prima il registro aveva 15 giorni fissi nel codice
(`DEFAULT_PUBLICATION_DAYS`) e si potevano cambiare solo atto per atto. Ora i giorni per tipo
sono un parametro della scuola: colonna jsonb `schools.albo_publication_days` (gruppo `ALBO` di
`criteria.ts`, `GET`/`POST school/albo-settings`), scritta dalla presidenza con una riga in
`audit_log`, letta dal personale. La costante resta solo come valore iniziale: un tipo che la
scuola non ha mai impostato, o un valore salvato non più valido, vale 15. Chi pubblica può
ancora indicare i giorni del singolo atto, che prevalgono. Una colonna jsonb e non una tabella:
sono sei numeri, letti a ogni pubblicazione con la riga della scuola, e un tipo di atto nuovo
non richiede di riscrivere i dati (vale il valore iniziale finché la scuola non sceglie).
```

## docs/devlog.md

```markdown
- 2026-11-08 — CONF-7: giorni di pubblicazione all'albo per tipo di atto scelti dalla scuola
  (`schools.albo_publication_days`, `GET`/`POST school/albo-settings`, `publicationDays` e
  `publicationDaysByKind` nel dominio, blocco nella pagina dell'albo della segreteria); 2 test
  del dominio, 1 e2e dell'API e 1 e2e della web (da far girare con il database). Migrazione da
  generare (una colonna e un GRANT UPDATE).
```

## docs/gaps.md

Mark CONF-7 as done (card already says «Fatto il 8/11»).

## Left open

- The real days per kind (calls, rankings) are still «da verificare» against the norms; the
  school can now set them, so it is no longer a code change.
- The web block uses native `<input type="number">` (as the publish dialog already does):
  `fields.tsx` has no number field yet.
