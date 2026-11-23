/**
 * Layers (docs/architecture.md › Layers). A package may depend only on lower layers:
 *   L0 domain                pure rules, Node built-ins only
 *   L0 contracts             API schemas, zod only
 *   L0 client                TypeScript client generated from the OpenAPI, Node built-ins only
 *   L0 test-paper            the rules of a written test (TOOL-4): nothing at all, it runs in a browser
 *   L0 lesson-deck           the rules of a slide presentation («Lezioni», LEZ-1): nothing at all, as test-paper
 *   L1 db                    domain
 *   L1 ui                    React controls and blocks only: no workspace package below it
 *   L1 tool-kit              ui, client, contracts: what every tool shares (connect, save, frame)
 *   L2 api                   domain, contracts, db, lesson-deck (its CommonJS build, LEZ-6)
 *   L2 web                   contracts, ui: it talks to the API, never to the database
 *   L2 verifica, supplenze,  contracts, ui, tool-kit, client, domain, test-paper, lesson-deck: a static site
 *      orario, lezioni      each, which reaches the register only through its API (`/client/…`)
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
      name: 'test-paper-is-pure',
      comment:
        'test-paper holds the rules of a test for the register and the tool «Verifica»: no package, no Node built-in (it runs in a browser).',
      severity: 'error',
      from: { path: '^packages/test-paper/src' },
      to: { pathNot: '^packages/test-paper/src' },
    },
    {
      name: 'lesson-deck-is-pure',
      comment:
        'lesson-deck holds the rules of a presentation of «Lezioni» for the tool, the register and the API: no package, no Node built-in (it runs in a browser).',
      severity: 'error',
      from: { path: '^packages/lesson-deck/src' },
      to: { pathNot: '^packages/lesson-deck/src' },
    },
    {
      name: 'domain-ignores-lesson-deck',
      comment:
        'domain and lesson-deck are peers at L0: proposals pass plain data, never the package.',
      severity: 'error',
      from: { path: '^packages/domain/src' },
      to: { path: '^packages/lesson-deck/' },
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
      name: 'ui-stands-alone',
      comment: 'ui draws controls for the register and the tools: no rules, no data, no app.',
      severity: 'error',
      from: { path: '^packages/ui/src' },
      to: { path: ['^packages/(domain|contracts|client|db|tool-kit)/', '^apps/'] },
    },
    {
      name: 'tool-kit-below-tools',
      comment: 'tool-kit runs in a browser: never the database or the rules of the server.',
      severity: 'error',
      from: { path: '^packages/tool-kit/src' },
      to: { path: ['^packages/(db|domain)/', '^apps/', 'node_modules/(pg|drizzle-orm)/'] },
    },
    {
      name: 'tools-only-through-api',
      comment: 'A tool is a site of its own: the register only through its API, no other app.',
      severity: 'error',
      from: { path: '^apps/(verifica|supplenze|orario|lezioni)/' },
      to: {
        path: ['^packages/db', '^apps/(api|web)/', 'node_modules/(pg|drizzle-orm)/'],
      },
    },
    {
      name: 'tools-stand-apart',
      comment: 'Each tool publishes alone: what two tools share goes in tool-kit or ui.',
      severity: 'error',
      from: { path: '^apps/(verifica|supplenze|orario|lezioni)/' },
      to: { path: '^apps/(verifica|supplenze|orario|lezioni)/', pathNot: '^apps/$1/' },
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
