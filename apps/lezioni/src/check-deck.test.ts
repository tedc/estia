import { sampleDeck, toFile } from '@registro/lesson-deck';
import { describe, expect, it } from 'vitest';
import { checkDeckText, jsonLines } from './check-deck';

const good = () => toFile(sampleDeck());

describe('jsonLines', () => {
  it('gives the line of every key and element, with the paths of the file reader', () => {
    const lines = jsonLines(good());
    expect(lines.get('format')).toBe(2);
    expect(lines.get('slides')).toBeGreaterThan(2);
    const text = good().split('\n');
    const at = (path: string) => text[(lines.get(path) ?? 0) - 1] ?? '';
    expect(at('slides[1].title')).toContain('"title": "Quattro passaggi"');
    expect(at('slides[1].images[0].licence')).toContain('"licence": "public_domain"');
    expect(at('slides[1]')).toContain('{');
  });

  it('says the line of a syntax error', () => {
    expect(() => jsonLines('{\n  "format": 1,\n  "title": "x"\n  "slides": []\n}')).toThrow(
      expect.objectContaining({ line: 4 }),
    );
    expect(() => jsonLines('{\n  "format": 1,\n')).toThrow(expect.objectContaining({ line: 3 }));
  });

  it('reads escapes, numbers and literals as JSON does', () => {
    const text = '{"a": "x\\"y\\u00e8", "b": [-1.5e3, true, false, null], "c": {}}';
    expect(JSON.parse(text)).toBeTruthy();
    expect([...jsonLines(text).keys()]).toEqual(['a', 'b', 'b[0]', 'b[1]', 'b[2]', 'b[3]', 'c']);
  });
});

describe('checkDeckText', () => {
  it('a right presentation exits with 0, and its advice does not count', () => {
    const report = checkDeckText('giusta.json', good());
    expect(report.exitCode).toBe(0);
    expect(report.errors).toBe(0);
    expect(report.lines[0]).toMatch(/^✓ giusta\.json · 2 slide, 14′/);
    expect(report.lines.slice(1).every((l) => l.startsWith('   AVVISO'))).toBe(true);
    expect(report.advice).toBe(report.lines.length - 1);
  });

  it('a broken JSON exits with 1 and says the line', () => {
    const text = good().replace('"title": "Quattro passaggi",', '"title": "Quattro passaggi"');
    const report = checkDeckText('rotta.json', text);
    const line = text.split('\n').findIndex((l) => l.includes('"title": "Quattro passaggi"')) + 2;
    expect(report.exitCode).toBe(1);
    expect(report.lines).toEqual([
      '✗ rotta.json · il file non si legge',
      `   ERRORE  riga ${line} · file_invalid · Il file non è un JSON valido.`,
    ]);
  });

  it('a field of the wrong type exits with 1 and says its line', () => {
    const data = JSON.parse(good());
    data.slides[1].minutes = 'dieci';
    const text = `${JSON.stringify(data, null, 2)}\n`;
    const line = text.split('\n').findIndex((l) => l.includes('"minutes": "dieci"')) + 1;
    const report = checkDeckText('tipo.json', text);
    expect(report.exitCode).toBe(1);
    expect(report.lines[1]).toBe(
      `   ERRORE  riga ${line} · file_invalid · slides[1].minutes: deve essere un numero.`,
    );
  });

  it('an image without legal basis is an ERRORE with the line of its field', () => {
    const data = JSON.parse(good());
    data.slides[1].images[0].basis = 'none';
    const text = JSON.stringify(data, null, 2);
    const line = text.split('\n').findIndex((l) => l.includes('"basis": "none"')) + 1;
    const report = checkDeckText('immagine.json', text);
    expect(report.exitCode).toBe(1);
    expect(report.lines).toContain(
      `   ERRORE  riga ${line} · slide s2 · images[0].basis · image_basis_missing · Slide 2 «Quattro passaggi»: l’immagine 1 non ha una base legale (licenza o art. 70-bis): serve per pubblicarla agli studenti.`,
    );
  });

  it('a field the file leaves out points to its slide', () => {
    const data = JSON.parse(good());
    delete data.slides[0].move;
    const text = JSON.stringify(data, null, 2);
    const slideLine = jsonLines(text).get('slides[0]');
    const report = checkDeckText('mossa.json', text);
    expect(report.exitCode).toBe(0);
    expect(report.lines).toContain(
      `   AVVISO  riga ${slideLine} · slide s1 · move · move_missing · Slide 1 «Dove finisce una pozzanghera?»: manca la mossa: che cosa fa la classe?`,
    );
  });

  it('errors come before advice, and a preset can be chosen', () => {
    const data = JSON.parse(good());
    data.slides[1].images[0].licence = 'unknown';
    const report = checkDeckText('due.json', JSON.stringify(data), { preset: 'storia-arte' });
    const kinds = report.lines.slice(1).map((l) => l.trim().split(' ')[0]);
    expect(kinds[0]).toBe('ERRORE');
    expect(kinds.lastIndexOf('ERRORE')).toBeLessThan(kinds.indexOf('AVVISO'));
    expect(report.lines.join('\n')).toContain('section_unknown');
  });

  it('a file of a newer format is an ERRORE', () => {
    const report = checkDeckText('nuova.json', '{"format": 2}');
    expect(report.exitCode).toBe(1);
    expect(report.lines[1]).toContain('aggiorna lo strumento');
  });
});
