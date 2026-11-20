// Every read of special-category data (GDPR art. 9: plans, health, discipline, religion and
// exemptions) leaves a row in audit_log, without the content (SEC-10, docs/rules/privacy-ai.md).
// `specialRelation()` is the gate of those data: called inside `actions.read(...)`, which writes
// nothing, the read goes untraced. Such a read goes through `actions.recordedRead(...)` (or a
// `write` wrapped in `recordingRefusal`). This script fails `pnpm check` when it finds one.
// Textual on purpose, dependency-free: it scans the API sources and matches the parentheses of
// each `actions.read(` call, skipping strings and comments.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCES = join(ROOT, 'apps/api/src');
const READ_CALL = /\bactions\s*\.\s*read\s*(<[^>(]*>)?\s*\(/g;
// A function or method declared in the file: `function name(`, `private async name<T>(`, …
const DECLARATION =
  /^[ \t]*(?:export\s+)?(?:(?:private|public|protected|static|async|function)\s+)*(\w+)\s*(?:<[^>(]*>)?\s*\(/gm;
const NOT_A_NAME = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'return',
  'await',
  'function',
]);

/** The index just after the bracket closing the one at `open`, ignoring strings and comments. */
export function closingParen(text, open) {
  return closing(text, open, '(', ')');
}

function closing(text, open, left, right) {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '/' && next === '/') {
      i = text.indexOf('\n', i);
      if (i < 0) return text.length;
      continue;
    }
    if (c === '/' && next === '*') {
      i = text.indexOf('*/', i + 2) + 1;
      if (i <= 0) return text.length;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      continue;
    }
    if (c === left) depth++;
    else if (c === right && --depth === 0) return i + 1;
  }
  return text.length;
}

const callsAny = (body, names) =>
  [...names].some((name) => new RegExp(`\\b${name}\\s*(<[^>(]*>)?\\s*\\(`).test(body));

/**
 * `specialRelation` and the functions of the same source that reach it (`private relation(…)
 * { return specialRelation(…) }`, and wrappers of those): calling any of them is the same gate.
 */
export function specialGates(text) {
  const declarations = [];
  for (const match of text.matchAll(DECLARATION)) {
    const name = match[1];
    if (NOT_A_NAME.has(name) || name === 'specialRelation') continue;
    const params = match.index + match[0].length - 1;
    const afterParams = closingParen(text, params);
    const brace = text.indexOf('{', afterParams);
    // A call (`foo(x);`) is not a declaration: its body brace must follow the signature.
    if (brace < 0 || /[;]/.test(text.slice(afterParams, brace))) continue;
    declarations.push({ name, body: text.slice(brace, closing(text, brace, '{', '}')) });
  }
  const gates = new Set(['specialRelation']);
  for (let grown = true; grown; ) {
    grown = false;
    for (const { name, body } of declarations)
      if (!gates.has(name) && callsAny(body, gates)) {
        gates.add(name);
        grown = true;
      }
  }
  return gates;
}

/** The lines (1-based) of the `actions.read(` calls of one source whose body reaches `specialRelation(`. */
export function untracedSpecialReads(text) {
  const gates = specialGates(text);
  const lines = [];
  for (const match of text.matchAll(READ_CALL)) {
    const open = match.index + match[0].length - 1;
    const body = text.slice(open, closingParen(text, open));
    if (callsAny(body, gates)) lines.push(text.slice(0, match.index).split('\n').length);
  }
  return lines;
}

function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

export function checkSpecialReads(root = SOURCES) {
  return sources(root).flatMap((file) =>
    untracedSpecialReads(readFileSync(file, 'utf8')).map(
      (line) => `${relative(ROOT, file)}:${line}`,
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = checkSpecialReads();
  if (found.length > 0) {
    console.error(
      'Reads of special-category data that leave no trace in audit_log (specialRelation inside actions.read):',
    );
    for (const at of found) console.error(`  ${at}`);
    console.error('Use actions.recordedRead (apps/api/src/common/actions.ts), SEC-10.');
    process.exit(1);
  }
  console.log('special reads: every specialRelation() read is recorded');
}
