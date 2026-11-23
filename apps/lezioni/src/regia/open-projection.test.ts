import { describe, expect, it } from 'vitest';
import { PLAIN_FEATURES, projectionFeatures } from './open-projection';

describe('the window of the projection', () => {
  it('is 1280×720 without the Window Management API, or with one screen only', () => {
    expect(PLAIN_FEATURES).toBe('width=1280,height=720');
    expect(projectionFeatures(null)).toBe(PLAIN_FEATURES);
    const one = { availLeft: 0, availTop: 0, availWidth: 1440, availHeight: 900 };
    expect(projectionFeatures({ screens: [one], currentScreen: one })).toBe(PLAIN_FEATURES);
  });

  it('takes the whole other screen when there is one', () => {
    const laptop = { availLeft: 0, availTop: 0, availWidth: 1440, availHeight: 900 };
    const wall = { availLeft: 1440, availTop: 0, availWidth: 1920, availHeight: 1080 };
    expect(projectionFeatures({ screens: [laptop, wall], currentScreen: laptop })).toBe(
      'left=1440,top=0,width=1920,height=1080',
    );
  });
});
