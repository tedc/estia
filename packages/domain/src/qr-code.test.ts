import { describe, expect, it } from 'vitest';
import {
  qrByteCapacity,
  qrDataCodewords,
  qrEncode,
  qrPenalty,
  qrRows,
  reedSolomonRemainder,
} from './qr-code';

describe('qrEncode', () => {
  it('computes the error correction of the standard example (HELLO WORLD, 1-M)', () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(reedSolomonRemainder(data, 10)).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });

  it('knows the capacity of each version', () => {
    expect(qrDataCodewords(1, 'M')).toBe(16);
    expect(qrDataCodewords(4, 'M')).toBe(64);
    expect(qrDataCodewords(7, 'Q')).toBe(88);
    expect(qrDataCodewords(10, 'H')).toBe(122);
    expect(qrByteCapacity(1, 'L')).toBe(17);
    expect(qrByteCapacity(4, 'M')).toBe(62);
    expect(qrByteCapacity(10, 'M')).toBe(213);
  });

  it('picks the smallest version from the minimum asked', () => {
    const short = qrEncode('ciao');
    expect(short.ok && short.code.version).toBe(1);
    const pagopa = qrEncode('PAGOPA|002|301000000000123456|80012345678|5000', {
      errorCorrection: 'M',
      minVersion: 4,
    });
    expect(pagopa.ok && pagopa.code.size).toBe(33);
    const long = qrEncode('x'.repeat(100), { errorCorrection: 'M' });
    expect(long.ok && long.code.version).toBe(6);
  });

  it('refuses a text too long for version 10 and a version out of range', () => {
    expect(qrEncode('x'.repeat(300))).toEqual({ ok: false, reason: 'qr_too_long' });
    expect(qrEncode('x', { minVersion: 0 })).toEqual({ ok: false, reason: 'qr_version_invalid' });
  });

  it('draws the finder patterns, the timing pattern and the format of the mask', () => {
    const result = qrEncode('PAGOPA|002|301000000000123456|80012345678|5000', { minVersion: 4 });
    if (!result.ok) throw new Error('not encoded');
    const rows = qrRows(result.code);
    expect(rows).toHaveLength(33);
    expect(rows[0]?.slice(0, 8)).toBe('11111110');
    expect(rows[0]?.slice(-8)).toBe('01111111');
    expect(rows[3]?.slice(0, 7)).toBe('1011101');
    expect(rows[32]?.slice(0, 7)).toBe('1111111');
    expect(rows[6]?.slice(8, 25)).toBe('10101010101010101');
    // The dark module next to the lower finder pattern.
    expect(rows[33 - 8]?.[8]).toBe('1');
    // Format bits of level M and the chosen mask, read around the upper-left finder.
    const formats: Record<number, string> = {
      0: '101010000010010',
      1: '101000100100101',
      2: '101111001111100',
      3: '101101101001011',
      4: '100010111111001',
      5: '100000011001110',
      6: '100111110010111',
      7: '100101010100000',
    };
    const at = (x: number, y: number) => rows[y]?.[x];
    const read = [0, 1, 2, 3, 4, 5, 7, 8].map((y) => at(8, y)).join('');
    const across = [7, 5, 4, 3, 2, 1, 0].map((x) => at(x, 8)).join('');
    // Bits 0..7 down column 8 (skipping the timing row), bits 8..14 along row 8 leftwards.
    const bits = (read + across).split('').reverse().join('');
    expect(bits).toBe(formats[result.code.mask]);
  });

  it('draws the version information from version 7', () => {
    const result = qrEncode('x'.repeat(120), { errorCorrection: 'L', minVersion: 7 });
    if (!result.ok) throw new Error('not encoded');
    expect(result.code.version).toBe(7);
    // Version 7 information: 000111110010010100, bit 0 at the top left of the block.
    const rows = qrRows(result.code);
    const size = result.code.size;
    let bits = '';
    for (let i = 17; i >= 0; i--) bits += rows[Math.floor(i / 3)]?.[size - 11 + (i % 3)];
    expect(bits).toBe('000111110010010100');
  });

  it('scores a uniform matrix worse than a checkerboard', () => {
    const plain = Array.from({ length: 21 }, () => new Array<boolean>(21).fill(false));
    const checker = Array.from({ length: 21 }, (_, y) =>
      Array.from({ length: 21 }, (_, x) => (x + y) % 2 === 0),
    );
    expect(qrPenalty(plain)).toBeGreaterThan(qrPenalty(checker));
  });
});
