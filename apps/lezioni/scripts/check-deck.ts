/**
 * check-deck: the check of one or more presentation files of «Lezioni» (LEZ-14, docs/formats/lezioni.md).
 *
 *   pnpm --filter @registro/lezioni check-deck lezione.json [altra.json …] [--preset storia-arte]
 *
 * Prints ERRORE (needed to publish, or a broken file) and AVVISO (advice) with the line of the file, and
 * exits with 1 only when there is an ERRORE; 2 when it is called wrong. Paths are read from the folder the
 * command was typed in (pnpm sets INIT_CWD), not from apps/lezioni.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PRESETS } from '@registro/lesson-deck';
import { checkDeckText } from '../src/check-deck';

const out = (line: string) => process.stdout.write(`${line}\n`);
const err = (line: string) => process.stderr.write(`${line}\n`);

const USAGE = `Uso: pnpm --filter @registro/lezioni check-deck <file.json> [altri file] [--preset ${PRESETS.map((p) => p.id).join('|')}]`;

function main(argv: string[]): number {
  const files: string[] = [];
  let preset: string | undefined;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    if (arg === '--preset') {
      preset = argv[i + 1];
      i += 1;
      if (!preset) {
        err(USAGE);
        return 2;
      }
    } else if (arg === '--help' || arg === '-h') {
      out(USAGE);
      return 0;
    } else if (arg !== '--') files.push(arg);
  }
  if (files.length === 0) {
    err(USAGE);
    return 2;
  }
  if (preset !== undefined && !PRESETS.some((p) => p.id === preset)) {
    err(`Il preset «${preset}» non si conosce: ${PRESETS.map((p) => p.id).join(', ')}.`);
    return 2;
  }

  const base = process.env.INIT_CWD ?? process.cwd();
  let exitCode = 0;
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(resolve(base, file), 'utf8');
    } catch {
      out(`✗ ${file} · il file non si apre`);
      exitCode = 1;
      continue;
    }
    const report = checkDeckText(file, text, preset ? { preset } : {});
    for (const line of report.lines) out(line);
    if (report.exitCode !== 0) exitCode = 1;
  }
  return exitCode;
}

process.exitCode = main(process.argv.slice(2));
