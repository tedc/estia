// Fails when an agent/contributor doc cites a repository path that does not exist.
// Docs that point at missing files send agents in circles (seen in storytold/photocraft).
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
// `.claude` holds other agents' worktrees: their docs are checked there, not here.
// tools/: git submodules of other projects, with their own documents and rules.
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.next', '.turbo', '.claude', 'tools']);
const PATH_LIKE =
  /`([A-Za-z0-9_.\-/]+\.(?:md|ts|tsx|mjs|cjs|json|yml|yaml|sql)|[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+\/?)`/g;
const PLACEHOLDER = /[<>{}*]|\.\.\.|…/;

function* markdownFiles(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (['site/vendor', 'site/_site', 'site/.jekyll-cache'].includes(relative(ROOT, full)))
      continue;
    // lstat: symlinks (CLAUDE.md, memory/*) point at files that are checked on their own.
    const stat = lstatSync(full, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) yield* markdownFiles(full);
    else if (entry.endsWith('.md')) yield full;
  }
}

function candidates(file, cited) {
  // A path is valid relative to the repo root or to the citing file.
  return [join(ROOT, cited), join(dirname(file), cited)];
}

const missing = [];
for (const file of markdownFiles(ROOT)) {
  const text = readFileSync(file, 'utf8');
  for (const [, cited] of text.matchAll(PATH_LIKE)) {
    if (PLACEHOLDER.test(cited) || cited.startsWith('http') || cited.includes('://')) continue;
    if (!cited.includes('/') && !/\.(md)$/.test(cited)) continue;
    if (cited.startsWith('@') || cited.startsWith('node:')) continue;
    if (!candidates(file, cited).some((p) => existsSync(p))) {
      missing.push(`${relative(ROOT, file)}: \`${cited}\``);
    }
  }
}

if (missing.length > 0) {
  console.error(`Docs cite ${missing.length} path(s) that do not exist:\n${missing.join('\n')}`);
  process.exit(1);
}
console.log('docs: every cited path exists');
