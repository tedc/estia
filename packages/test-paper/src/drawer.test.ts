import { describe, expect, it } from 'vitest';
import { ASSESSMENT_FILE, parseDrawerOrigin, reseedPaper, samplePaper } from './index';

describe('a paper in the teacher drawer (TOOL-48)', () => {
  it('names the file of «Verifica» and its version, shared with the register', () => {
    expect(ASSESSMENT_FILE).toEqual({ tool: 'assessment', version: 3 });
  });

  it('takes a new seed on duplication, leaving the original as it was', () => {
    const paper = samplePaper();
    const copy = reseedPaper(paper, paper.seed + 1);
    expect(copy.seed).toBe(paper.seed + 1);
    expect(copy.sections).toEqual(paper.sections);
    expect(paper.seed).not.toBe(copy.seed);
  });

  it('reads the item and the version a file came from, or none', () => {
    const itemId = 'dwi_0123456789abcdefghjk';
    expect(parseDrawerOrigin({ itemId, basedOn: 4 })).toEqual({ itemId, basedOn: 4 });
    expect(parseDrawerOrigin(null)).toBeNull();
    expect(parseDrawerOrigin(undefined)).toBeNull();
    expect(parseDrawerOrigin({ itemId: 'stu_0123456789abcdefghjk', basedOn: 4 })).toBe('invalid');
    expect(parseDrawerOrigin({ itemId, basedOn: 0 })).toBe('invalid');
  });
});
