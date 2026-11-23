import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sampleDeck, toFile } from '@registro/lesson-deck';
import { afterAll, describe, expect, it } from 'vitest';

const SCRIPT = fileURLToPath(new URL('./check-deck.ts', import.meta.url));
const APP = fileURLToPath(new URL('..', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'check-deck-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function run(...args: string[]) {
  const out = spawnSync(process.execPath, ['--import', 'tsx', SCRIPT, ...args], {
    encoding: 'utf8',
    // tsx resolves from the app, the files from the folder the command was typed in (INIT_CWD)
    cwd: APP,
    env: { ...process.env, INIT_CWD: dir },
  });
  return { code: out.status, stdout: out.stdout, stderr: out.stderr };
}

describe('scripts/check-deck.ts', () => {
  it('a right presentation exits with 0', () => {
    writeFileSync(join(dir, 'giusta.json'), toFile(sampleDeck()));
    const out = run('giusta.json');
    expect(out.stderr).toBe('');
    expect(out.code).toBe(0);
    expect(out.stdout).toContain('✓ giusta.json');
  });

  it('one with a mistake of format exits with 1 and says the line', () => {
    writeFileSync(
      join(dir, 'rotta.json'),
      '{\n  "format": 1,\n  "title": "Inventata"\n  "slides": []\n}\n',
    );
    const out = run('giusta.json', 'rotta.json');
    expect(out.code).toBe(1);
    expect(out.stdout).toContain('✓ giusta.json');
    expect(out.stdout).toContain('✗ rotta.json');
    expect(out.stdout).toContain('ERRORE  riga 4 · file_invalid');
  });

  it('a missing file is an error, and no file at all prints the usage', () => {
    expect(run('manca.json').stdout).toContain('✗ manca.json · il file non si apre');
    expect(run('manca.json').code).toBe(1);
    const none = run();
    expect(none.code).toBe(2);
    expect(none.stderr).toContain('Uso:');
  });

  it('--preset chooses the rules', () => {
    const out = run('--preset', 'storia-arte', 'giusta.json');
    expect(out.code).toBe(0);
    expect(out.stdout).toContain('section_unknown');
  });

  it('an unknown --preset is a wrong call, not a silent «generic»', () => {
    const out = run('--preset', 'storia_arte', 'giusta.json');
    expect(out.code).toBe(2);
    expect(out.stderr).toContain('«storia_arte»');
    expect(out.stdout).toBe('');
  });
});
