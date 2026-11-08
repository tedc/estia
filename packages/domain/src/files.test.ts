import { describe, expect, it } from 'vitest';
import { checkUpload, cleanFilename, detectFileType } from './files';

const pdf = new TextEncoder().encode('%PDF-1.7\n...');
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0]);

describe('detectFileType', () => {
  it('reads the type from the content, not the name', () => {
    expect(detectFileType(pdf, 'x.png')).toBe('application/pdf');
    expect(detectFileType(png, 'foto.pdf')).toBe('image/png');
    expect(detectFileType(zip, 'verbale.docx')).toMatch(/wordprocessingml/);
    expect(detectFileType(zip, 'archivio.zip')).toBeNull();
    expect(detectFileType(exe, 'documento.pdf')).toBeNull();
  });

  it('recognises a .json document only by name and content together', () => {
    const paper = new TextEncoder().encode('{"formato":"verifiche/prova","versione":1}');
    expect(detectFileType(paper, 'frazioni.json')).toBe('application/json');
    expect(detectFileType(paper, 'frazioni.txt')).toBeNull();
    expect(detectFileType(new TextEncoder().encode('"testo"'), 'a.json')).toBeNull();
    expect(detectFileType(new TextEncoder().encode('{rotto'), 'a.json')).toBeNull();
    expect(detectFileType(new Uint8Array([0x7b, 0xff, 0x7d]), 'a.json')).toBeNull();
  });

  it('never allows a .json where the owner did not ask for it', () => {
    const paper = new TextEncoder().encode('{}');
    expect(checkUpload({ bytes: paper, filename: 'a.json', maxBytes: 100 })).toMatchObject({
      reason: 'type_not_allowed',
    });
  });
});

describe('cleanFilename', () => {
  it('drops paths and control characters', () => {
    expect(cleanFilename('../../etc/passwd')).toBe('passwd');
    expect(cleanFilename('C:\\Users\\a\\verbale.pdf')).toBe('verbale.pdf');
    expect(cleanFilename('a\u0000b"c.pdf')).toBe('abc.pdf');
    expect(cleanFilename('..')).toBe('file');
    expect(cleanFilename(`${'x'.repeat(200)}.pdf`)).toHaveLength(120);
  });
});

describe('checkUpload', () => {
  it('limits size and types', () => {
    expect(checkUpload({ bytes: pdf, filename: 'circolare.pdf', maxBytes: 1000 })).toEqual({
      ok: true,
      contentType: 'application/pdf',
      filename: 'circolare.pdf',
    });
    expect(checkUpload({ bytes: new Uint8Array(), filename: 'a.pdf', maxBytes: 10 })).toMatchObject(
      { reason: 'empty' },
    );
    expect(checkUpload({ bytes: pdf, filename: 'a.pdf', maxBytes: 5 })).toMatchObject({
      reason: 'too_large',
    });
    expect(checkUpload({ bytes: exe, filename: 'a.pdf', maxBytes: 1000 })).toMatchObject({
      reason: 'type_not_recognised',
    });
    expect(
      checkUpload({
        bytes: png,
        filename: 'a.png',
        maxBytes: 1000,
        allowedTypes: ['application/pdf'],
      }),
    ).toMatchObject({ reason: 'type_not_allowed' });
  });
});
