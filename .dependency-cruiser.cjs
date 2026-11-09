/**
 * Layers (docs/architecture.md › Layers). A package may depend only on lower layers:
 *   L0 domain                pure rules, Node built-ins only
 *   L0 contracts             API schemas, zod only
 *   L0 client                TypeScript client generated from the OpenAPI, Node built-ins only
 *   L1 db                    domain
 *   L2 api                   domain, contracts, db
 *   L2 web                   contracts only: it talks to the API, never to the database
 * Run with `pnpm layers`; CI fails on any violation.
 */
module.exports = {
  forbidden: [
    {
      name: 'no-unresolvable',
      comment: 'An import that does not resolve hides its layer: undeclared dependency or typo.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-is-pure',
      comment: 'domain holds the rules: no framework, no database, no other workspace package.',
      severity: 'error',
      from: { path: '^packages/domain/src' },
      to: { dependencyTypesNot: ['core', 'local'], pathNot: '^packages/domain/src' },
    },
    {
      name: 'contracts-only-zod',
      severity: 'error',
      from: { path: '^packages/contracts/src' },
      to: {
        dependencyTypesNot: ['local'],
        pathNot: ['^packages/contracts/src', 'node_modules/zod/'],
      },
    },
    {
      name: 'client-stands-alone',
      comment: 'client is for third parties: it knows the API only through its OpenAPI document.',
      severity: 'error',
      from: { path: '^packages/client/src' },
      to: { dependencyTypesNot: ['core', 'local'], pathNot: '^packages/client/src' },
    },
    {
      name: 'db-below-api',
      comment: 'db may use domain, never contracts or an app.',
      severity: 'error',
      from: { path: '^packages/db/src' },
      to: { path: ['^packages/contracts', '^apps/'] },
    },
    {
      name: 'packages-never-import-apps',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'web-only-through-api',
      comment: 'The web app reads data through the public API, like any other client.',
      severity: 'error',
      from: { path: '^apps/web/' },
      to: {
        path: ['^packages/db', '^packages/domain', '^apps/api', 'node_modules/(pg|drizzle-orm)/'],
      },
    },
  ],
  options: {
    doNotFollow: { path: ['node_modules', '(^|/)dist/'] },
    exclude: {
      path: ['(^|/)\\.next/', '\\.test\\.ts$', 'drizzle\\.config\\.ts$', 'vitest\\.config\\.m?ts$'],
    },
    tsPreCompilationDeps: true,
    // The web app's `@/…` alias; no other package uses path aliases.
    tsConfig: { fileName: 'tsconfig.depcruise.json' },
    combinedDependencies: true,
    preserveSymlinks: false,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.d.ts'],
    },
  },
};
