# Integration notes — DOC-1 (school document templates)

## Migrations

| File                                                     | What                                                           |
|----------------------------------------------------------|----------------------------------------------------------------|
| packages/db/drizzle/0284_doc_1_document_templates.sql     | generated: enum `document_template_scope`, two tables, FKs, indexes |
| packages/db/drizzle/0285_doc_1_document_templates_rls.sql | custom: RLS, grants, cancellation guard, retired-template guard |

Plus `packages/db/drizzle/meta/0284_snapshot.json`, `0285_snapshot.json` and two `_journal.json` entries
(idx 284, 285). If main already has 0284+, renumber: delete the two SQL files, the two snapshots and the two
journal entries, then on top of main run `pnpm --filter @registro/db exec drizzle-kit generate --name
doc_1_document_templates` and `... generate --custom --name doc_1_document_templates_rls`, and paste the
content of the old 0285 into the new custom file. Check that a second `generate` says "No schema changes".

## What to run

```sh
docker compose up -d
pnpm install
pnpm --filter @registro/client generate   # paths.ts was regenerated here; redo if other routes landed
pnpm check
```

The DB suites were NOT run in this branch (no migrations run against any database, by instruction):
`packages/db/src/rls.test.ts` (new describe «row-level security: document templates») and
`apps/api/src/document-templates/document-templates.e2e.test.ts` must be run at integration. Lint,
typecheck, unit tests, `pnpm layers`, `pnpm docs:check` are green.

## Manual SQL review points

- `document_templates_active_name_unique`: expression index `(school_id, lower(btrim(name))) WHERE cancelled_at is null`.
- `document_templates_retired_check`: `(cancelled_at is null) = (cancelled_by is null and cancellation_reason is null)`.
- `document_template_versions`: no CHECK on `channel`, `visibility`, `filled_by`, `signatures` values on purpose
  (domain validates; values are add-only); CHECKs on jsonb types, `cardinality(filled_by) > 0`, `not albo or protocol`.
- `registro_guard_template_version()` (BEFORE INSERT on versions) reads `document_templates` as the invoker under
  RLS: fine because both rows share `school_id` (the same-school FK guarantees it).
- Grants: SELECT, INSERT on both tables; UPDATE only of the three cancellation columns on `document_templates`;
  no UPDATE on versions; no DELETE anywhere.
- No FK on `course_ids text[]` (arrays cannot be FKs): the API checks the ids exist in the tenant.

## Shared files touched (small edits)

`packages/db/src/schema/index.ts`, `packages/db/src/schema/enums.ts`, `packages/domain/src/{index,ids,vocabulary}.ts`,
`packages/contracts/src/{index,common}.ts` (id prefixes `dtm`, `dtv` appended at the end), `apps/api/src/app.module.ts`,
`apps/api/src/common/vocabulary.test.ts`, `packages/db/src/rls.test.ts`, `packages/client/src/paths.ts` (generated),
`docs/data-model.md`, `docs/api.md`, `docs/decisions.md`, `docs/tasks/DOC-1.md`.
Not touched (integrator): `docs/gaps.md`, `docs/devlog.md`, `memory/current-task.md`.

## Risks and reconciliation

- **ORD-2**: school orders are a local list `TEMPLATE_SCHOOL_ORDERS` (domain `document-templates.ts` and contracts),
  with ORD-1's proposed values (`infanzia`, `primaria`, `secondaria_primo_grado`, ...). When ORD-2 lands its
  vocabulary, replace the local list with it (TODO(ORD-2) comments); if keys differ, migrate `school_orders`.
- **DOC-2**: sources are only checked for their form (`teaching.topics`); pass `knownSources` to
  `checkTemplateDefinition` once the catalog exists.
- **DOC-5**: approver is not in the version yet; add it as a new column with a default (additive).
- Permissions: manage = `ADMIN_ROLES` (`register.admin`), read = `staff.member`. No new capability added.
- Template name/description/applicability cannot be changed after creation (only via a new template): follow-up.
