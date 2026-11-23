import { describe, expect, it } from 'vitest';
import { inlineParts, markdownBlocks, plainText } from './markdown';

describe('the light Markdown of the study text', () => {
  it('splits paragraphs at blank lines and joins the lines of one', () => {
    expect(markdownBlocks('Prima riga\nseconda riga.\n\nAltro paragrafo.')).toEqual([
      { kind: 'p', text: 'Prima riga seconda riga.', note: false },
      { kind: 'p', text: 'Altro paragrafo.', note: false },
    ]);
  });

  it('reads lists with «- » and «1. », and joins two lists of the same kind', () => {
    expect(markdownBlocks('- uno\n- due\n\n- tre\n\n1. primo\n2) secondo')).toEqual([
      { kind: 'ul', items: ['uno', 'due', 'tre'] },
      { kind: 'ol', items: ['primo', 'secondo'] },
    ]);
  });

  it('a paragraph all in italics is a note', () => {
    expect(markdownBlocks('*Una nota a margine.*')).toEqual([
      { kind: 'p', text: 'Una nota a margine.', note: true },
    ]);
  });

  it('reads bold and italics inside a line, and drops the escapes', () => {
    expect(inlineParts('Il **rosone** è *rotondo*, non \\*quadrato\\*.')).toEqual([
      { kind: 'text', text: 'Il ' },
      { kind: 'strong', text: 'rosone' },
      { kind: 'text', text: ' è ' },
      { kind: 'em', text: 'rotondo' },
      { kind: 'text', text: ', non *quadrato*.' },
    ]);
    expect(inlineParts('')).toEqual([]);
  });

  it('never reads markup as HTML: a tag stays text', () => {
    expect(inlineParts('<img src=x onerror=alert(1)>')).toEqual([
      { kind: 'text', text: '<img src=x onerror=alert(1)>' },
    ]);
  });

  it('gives the plain text without marks', () => {
    expect(plainText('Il **rosone**\n\n- uno\n- due')).toBe('Il rosone\n\n– uno\n– due');
  });
});
