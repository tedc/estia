import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PUBLISH_POLICY,
  mayPublish,
  type PublishPolicy,
  receiptSummary,
} from './communications';

const ADMIN = { isAdmin: true, isStaff: true, teachesClass: false };
const TEACHER_OF_CLASS = { isAdmin: false, isStaff: true, teachesClass: true };
const COORDINATOR = { isAdmin: false, isStaff: true, teachesClass: true, coordinatesClass: true };
const OTHER_TEACHER = { isAdmin: false, isStaff: true, teachesClass: false };
const SITE_HEAD = { isAdmin: false, isStaff: true, teachesClass: false, headsCampus: true };
const FAMILY = { isAdmin: false, isStaff: false, teachesClass: false };
const DEFAULT = DEFAULT_PUBLISH_POLICY;

describe('mayPublish with the default policy (the rule before CONF-4)', () => {
  it('lets the administration publish anything', () => {
    for (const scope of ['school', 'class', 'people', 'campus'] as const) {
      expect(mayPublish(scope, ADMIN, DEFAULT)).toEqual({ ok: true });
    }
  });

  it('keeps school-wide and plesso circulars to the administration', () => {
    expect(mayPublish('school', TEACHER_OF_CLASS, DEFAULT)).toEqual({
      ok: false,
      reason: 'admin_required',
    });
    expect(mayPublish('campus', SITE_HEAD, DEFAULT)).toEqual({
      ok: false,
      reason: 'admin_required',
    });
  });

  it('lets only the teachers of a class write to it', () => {
    expect(mayPublish('class', TEACHER_OF_CLASS, DEFAULT)).toEqual({ ok: true });
    expect(mayPublish('class', OTHER_TEACHER, DEFAULT)).toEqual({
      ok: false,
      reason: 'class_teacher_required',
    });
  });

  it('lets staff, not families, write to named people', () => {
    expect(mayPublish('people', OTHER_TEACHER, DEFAULT)).toEqual({ ok: true });
    expect(mayPublish('people', FAMILY, DEFAULT)).toEqual({ ok: false, reason: 'staff_required' });
    expect(mayPublish('class', FAMILY, DEFAULT).ok).toBe(false);
  });
});

describe('mayPublish with the school’s own policy', () => {
  it('lets the head of a plesso write to it, not to another', () => {
    const policy: PublishPolicy = { ...DEFAULT, campus: 'site_head' };
    expect(mayPublish('campus', SITE_HEAD, policy)).toEqual({ ok: true });
    expect(mayPublish('campus', OTHER_TEACHER, policy)).toEqual({
      ok: false,
      reason: 'site_head_required',
    });
  });

  it('can reserve a class to its coordinator', () => {
    const policy: PublishPolicy = { ...DEFAULT, class: 'coordinator' };
    expect(mayPublish('class', COORDINATOR, policy)).toEqual({ ok: true });
    expect(mayPublish('class', TEACHER_OF_CLASS, policy)).toEqual({
      ok: false,
      reason: 'class_coordinator_required',
    });
  });

  it('can reserve a class or named people to the administration', () => {
    const policy: PublishPolicy = { ...DEFAULT, class: 'admin', people: 'admin' };
    expect(mayPublish('class', COORDINATOR, policy)).toEqual({
      ok: false,
      reason: 'admin_required',
    });
    expect(mayPublish('people', OTHER_TEACHER, policy)).toEqual({
      ok: false,
      reason: 'admin_required',
    });
    expect(mayPublish('people', ADMIN, policy)).toEqual({ ok: true });
  });

  it('can open the whole school to the staff, never to families', () => {
    const policy: PublishPolicy = { ...DEFAULT, school: 'staff', campus: 'staff' };
    expect(mayPublish('school', OTHER_TEACHER, policy)).toEqual({ ok: true });
    expect(mayPublish('campus', OTHER_TEACHER, policy)).toEqual({ ok: true });
    expect(mayPublish('school', FAMILY, policy)).toEqual({ ok: false, reason: 'staff_required' });
  });

  it('treats a rule it no longer knows as administration only', () => {
    const policy = { ...DEFAULT, people: 'everyone' } as unknown as PublishPolicy;
    expect(mayPublish('people', OTHER_TEACHER, policy)).toEqual({
      ok: false,
      reason: 'admin_required',
    });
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
