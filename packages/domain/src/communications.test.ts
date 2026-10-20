import { describe, expect, it } from 'vitest';
import { mayPublish, receiptSummary } from './communications';

const ADMIN = { isAdmin: true, isStaff: true, teachesClass: false };
const TEACHER_OF_CLASS = { isAdmin: false, isStaff: true, teachesClass: true };
const OTHER_TEACHER = { isAdmin: false, isStaff: true, teachesClass: false };
const FAMILY = { isAdmin: false, isStaff: false, teachesClass: false };

describe('mayPublish', () => {
  it('lets the administration publish anything', () => {
    for (const scope of ['school', 'class', 'people'] as const) {
      expect(mayPublish(scope, ADMIN)).toEqual({ ok: true });
    }
  });

  it('keeps school-wide circulars to the administration', () => {
    expect(mayPublish('school', TEACHER_OF_CLASS)).toEqual({ ok: false, reason: 'admin_required' });
  });

  it('lets only the teachers of a class write to it', () => {
    expect(mayPublish('class', TEACHER_OF_CLASS)).toEqual({ ok: true });
    expect(mayPublish('class', OTHER_TEACHER)).toEqual({
      ok: false,
      reason: 'class_teacher_required',
    });
  });

  it('lets staff, not families, write to named people', () => {
    expect(mayPublish('people', OTHER_TEACHER)).toEqual({ ok: true });
    expect(mayPublish('people', FAMILY)).toEqual({ ok: false, reason: 'staff_required' });
    expect(mayPublish('class', FAMILY).ok).toBe(false);
  });
});

describe('receiptSummary', () => {
  it('counts who has read and who has not', () => {
    expect(
      receiptSummary([
        { readAt: new Date() },
        { readAt: null },
        { readAt: '2026-10-20T10:00:00Z' },
      ]),
    ).toEqual({ total: 3, read: 2, unread: 1 });
  });

  it('is all zero without recipients', () => {
    expect(receiptSummary([])).toEqual({ total: 0, read: 0, unread: 0 });
  });
});
