import { describe, expect, it } from 'vitest';
import { groupedNoticeCode, qrPath } from './qr';

describe('qrPath', () => {
  it('draws one unit square per dark module, inside the quiet zone', () => {
    expect(qrPath(['10', '01'])).toBe('M4 4h1v1h-1zM5 5h1v1h-1z');
    expect(qrPath(['00'])).toBe('');
  });
});

describe('groupedNoticeCode', () => {
  it('groups the 18 digits by four', () => {
    expect(groupedNoticeCode('301000000000123456')).toBe('3010 0000 0000 1234 56');
  });
});
