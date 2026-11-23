import { describe, expect, it } from 'vitest';
import {
  CANVAS,
  DEFAULT_MINIMUMS,
  fitFloor,
  fitText,
  fontPixels,
  fontSize,
  minimumOf,
  type SizeRole,
  TEXT_SIZES,
} from './canvas';

const ROLES: SizeRole[] = ['title', 'body', 'point', 'extra', 'label'];

describe('the canvas', () => {
  it('is one fixed 16:9 canvas of 1280×720', () => {
    expect(CANVAS).toEqual({ width: 1280, height: 720 });
    expect(CANVAS.width / CANVAS.height).toBeCloseTo(16 / 9);
  });

  it('starts with body 22 and title 34 as minimums, and every written size is above them', () => {
    expect(DEFAULT_MINIMUMS).toEqual({ body: 22, title: 34 });
    for (const sizes of Object.values(TEXT_SIZES)) {
      for (const role of ROLES) expect(sizes[role]).toBeGreaterThanOrEqual(minimumOf(role));
    }
    // Without an image the text takes the whole canvas and is larger.
    expect(TEXT_SIZES.textOnly.title).toBeGreaterThan(TEXT_SIZES.withImage.title);
    expect(TEXT_SIZES.textOnly.body).toBeGreaterThan(TEXT_SIZES.withImage.body);
  });

  it('never goes below the minimum, whatever the fit and the teacher’s scale', () => {
    for (const sizes of Object.values(TEXT_SIZES)) {
      for (const role of ROLES) {
        for (const fit of [1, 0.8, 0.5, 0.2, 0]) {
          for (const scale of [0.7, 1, 1.8]) {
            expect(fontPixels(role, sizes, fit, scale)).toBeGreaterThanOrEqual(minimumOf(role));
          }
        }
      }
    }
    // The CSS keeps the same rule, so the browser never draws less even while measuring.
    expect(fontSize('body', TEXT_SIZES.withImage)).toBe(
      'max(22px, calc(26px * var(--fit, 1) * var(--scale, 1)))',
    );
    expect(fontSize('title', TEXT_SIZES.withImage)).toMatch(/^max\(34px,/);
    // Another school's minimums are passed in.
    expect(fontSize('body', TEXT_SIZES.withImage, { body: 24, title: 36 })).toMatch(/^max\(24px,/);
  });

  it('shrinks only as much as needed', () => {
    const sizes = TEXT_SIZES.withImage;
    expect(fitText(() => true, sizes)).toEqual({ fit: 1, overflow: false, scrolls: false });
    const result = fitText((f) => f <= 0.9, sizes);
    expect(result.overflow).toBe(false);
    expect(result.fit).toBeLessThanOrEqual(0.9);
    expect(result.fit).toBeGreaterThan(0.85);
  });

  it('a slide too long is «troppo lunga» at the floor instead of going below the minimum', () => {
    const sizes = TEXT_SIZES.withImage;
    const calls: number[] = [];
    const result = fitText((f) => {
      calls.push(f);
      return false;
    }, sizes);
    expect(result).toEqual({ fit: fitFloor(sizes), overflow: true, scrolls: false });
    for (const role of ROLES) {
      expect(fontPixels(role, sizes, result.fit, 1)).toBeGreaterThanOrEqual(minimumOf(role));
    }
    // The floor is where the largest minimum is reached: below it nothing would change.
    expect(Math.min(...calls)).toBeCloseTo(fitFloor(sizes));
    expect(calls.length).toBeLessThan(40);
  });

  it('with the text enlarged by the teacher the slide scrolls instead of shrinking', () => {
    const sizes = TEXT_SIZES.textOnly;
    expect(fitText(() => false, sizes, 1.4)).toEqual({ fit: 1, overflow: false, scrolls: true });
    expect(fitText(() => true, sizes, 1.4)).toEqual({ fit: 1, overflow: false, scrolls: false });
  });
});

describe('the floor of the fit', () => {
  it('is where the last text reaches its minimum, not the first', () => {
    // With an image the label is written at its minimum already: the others still shrink.
    const sizes = TEXT_SIZES.withImage;
    expect(fitFloor(sizes)).toBeCloseTo(34 / 44);
    for (const role of ROLES) {
      expect(fontPixels(role, sizes, fitFloor(sizes), 1)).toBeCloseTo(minimumOf(role));
    }
  });
});
