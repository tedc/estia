import { describe, expect, it } from 'vitest';
import {
  checkConversationStart,
  DEFAULT_MESSAGING_WINDOW,
  withinMessagingWindow,
} from './messages';

describe('withinMessagingWindow', () => {
  it('allows writing only on the days and hours the school decided', () => {
    expect(withinMessagingWindow(DEFAULT_MESSAGING_WINDOW, 3, '10:30')).toBe(true);
    expect(withinMessagingWindow(DEFAULT_MESSAGING_WINDOW, 3, '19:00')).toBe(true);
    expect(withinMessagingWindow(DEFAULT_MESSAGING_WINDOW, 3, '19:01')).toBe(false);
    expect(withinMessagingWindow(DEFAULT_MESSAGING_WINDOW, 3, '07:59')).toBe(false);
    expect(withinMessagingWindow(DEFAULT_MESSAGING_WINDOW, 6, '10:00')).toBe(false);
  });
});

describe('checkConversationStart', () => {
  it('wants both sides concerned by the student', () => {
    expect(
      checkConversationStart({ starter: 'family', staffConcerned: true, familyConcerned: true }),
    ).toEqual({
      ok: true,
    });
    expect(
      checkConversationStart({ starter: 'family', staffConcerned: false, familyConcerned: true }),
    ).toEqual({
      ok: false,
      reason: 'staff_not_concerned',
    });
    expect(
      checkConversationStart({ starter: 'staff', staffConcerned: true, familyConcerned: false }),
    ).toEqual({
      ok: false,
      reason: 'family_not_concerned',
    });
  });
});
