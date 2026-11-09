import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkPubliccode, parseYamlSubset } from './check-publiccode.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const LONG = 'x'.repeat(200);

/** A minimal valid document; each test breaks one thing. */
function validDoc(root) {
  writeFileSync(join(root, 'logo.svg'), '<svg/>');
  return {
    publiccodeYmlVersion: '0.4',
    name: 'Example',
    url: 'https://example.org/repo',
    logo: 'logo.svg',
    platforms: ['web'],
    categories: ['communications'],
    developmentStatus: 'development',
    softwareType: 'standalone/web',
    intendedAudience: { scope: ['education'] },
    description: {
      it: { shortDescription: 'Breve', longDescription: LONG, features: ['Una funzione'] },
    },
    legal: { license: 'AGPL-3.0-or-later' },
    maintenance: { type: 'internal', contacts: [{ name: 'Mario Rossi' }] },
    localisation: { localisationReady: false, availableLanguages: ['it'] },
    it: { countryExtensionVersion: '1.0', piattaforme: { spid: true } },
  };
}

describe('parseYamlSubset', () => {
  it('reads folded blocks, keeping blank lines as newlines', () => {
    const doc = parseYamlSubset(
      ['a: >', '  one', '  two', '', '', '  three', 'b: >-', '  four', '  five', 'c: 1'].join('\n'),
    );
    expect(doc.a).toBe('one two\n\nthree\n');
    expect(doc.b).toBe('four five');
    expect(doc.c).toBe('1');
  });

  it('reads quoted strings, booleans, comments and nested maps', () => {
    const doc = parseYamlSubset(
      [
        '# comment',
        'v: "0.4"',
        "w: 'single'",
        'outer:',
        '  inner:',
        '    yes: true # trailing',
        '    no: false',
        '  list:',
        '    - one',
        '    - two',
      ].join('\n'),
    );
    expect(doc).toEqual({
      v: '0.4',
      w: 'single',
      outer: { inner: { yes: true, no: false }, list: ['one', 'two'] },
    });
  });

  it('reads lists of maps', () => {
    const doc = parseYamlSubset(
      [
        'dependsOn:',
        '  open:',
        '    - name: PostgreSQL',
        '      versionMin: "18"',
        '    - name: Node.js',
        '      optional: false',
      ].join('\n'),
    );
    expect(doc.dependsOn.open).toEqual([
      { name: 'PostgreSQL', versionMin: '18' },
      { name: 'Node.js', optional: false },
    ]);
  });

  it('rejects repeated keys and unexpected indentation', () => {
    expect(() => parseYamlSubset('a: 1\na: 2')).toThrow(/chiave ripetuta/);
    expect(() => parseYamlSubset('a:\n  b: 1\n    c: 2')).toThrow(/rientro inatteso/);
  });
});

describe('checkPubliccode', () => {
  const root = mkdtempSync(join(tmpdir(), 'publiccode-'));
  const errorsOf = (change) => {
    const doc = validDoc(root);
    change(doc);
    return checkPubliccode(doc, { root }).errors;
  };

  it('accepts a valid document', () => {
    expect(checkPubliccode(validDoc(root), { root })).toEqual({ errors: [], warnings: [] });
  });

  it.each([
    ['an unknown category', (d) => d.categories.push('school-management'), /categories/],
    ['an unknown scope', (d) => d.intendedAudience.scope.push('schools'), /scope/],
    [
      'a shortDescription over 150 characters',
      (d) => {
        d.description.it.shortDescription = 'x'.repeat(151);
      },
      /shortDescription oltre 150/,
    ],
    [
      'a longDescription under 150 characters',
      (d) => {
        d.description.it.longDescription = 'short';
      },
      /longDescription/,
    ],
    [
      'a missing logo file',
      (d) => {
        d.logo = 'missing.svg';
      },
      /logo: missing.svg non esiste/,
    ],
    [
      'a contract without contractors',
      (d) => {
        d.maintenance = { type: 'contract' };
      },
      /contractors/,
    ],
    [
      'an unknown it.piattaforme key',
      (d) => {
        d.it.piattaforme.spidd = true;
      },
      /spidd/,
    ],
  ])('reports %s', (_, change, message) => {
    const errors = errorsOf(change);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(message);
  });

  it('reports TODO values as warnings, not errors', () => {
    const doc = validDoc(root);
    doc.url = 'https://github.com/TODO/registro';
    doc.maintenance.contacts = [{ name: 'TODO' }];
    const { errors, warnings } = checkPubliccode(doc, { root });
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      "url: ancora TODO (serve l'umano)",
      "maintenance.contacts[0].name: ancora TODO (serve l'umano)",
    ]);
  });

  it('passes on the real publiccode.yml', () => {
    const doc = parseYamlSubset(readFileSync(join(ROOT, 'publiccode.yml'), 'utf8'));
    expect(checkPubliccode(doc).errors).toEqual([]);
    expect(doc.description.it.longDescription.length).toBeGreaterThan(1000);
    expect(doc.dependsOn.open).toHaveLength(2);
  });
});
