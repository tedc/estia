import { describe, expect, it } from 'vitest';
import { checkClassEvent, readableInClass } from './class-events';

const draft = {
  kind: 'field_trip' as const,
  hasCommunication: false,
  fromSlot: null,
  toSlot: null,
  note: null,
};

describe('checkClassEvent', () => {
  it('accepts a whole-day field trip and an assembly in two hours', () => {
    expect(checkClassEvent(draft)).toEqual({ ok: true });
    expect(checkClassEvent({ ...draft, kind: 'class_assembly', fromSlot: 5, toSlot: 6 })).toEqual({
      ok: true,
    });
  });

  it('ties the communication to its kind', () => {
    expect(checkClassEvent({ ...draft, kind: 'communication_read' })).toEqual({
      ok: false,
      reason: 'communication_required',
    });
    expect(checkClassEvent({ ...draft, hasCommunication: true })).toEqual({
      ok: false,
      reason: 'communication_not_allowed',
    });
    expect(
      checkClassEvent({ ...draft, kind: 'communication_read', hasCommunication: true }),
    ).toEqual({ ok: true });
  });

  it('asks what happened for other, and hours in order', () => {
    expect(checkClassEvent({ ...draft, kind: 'other', note: ' ' })).toEqual({
      ok: false,
      reason: 'note_required',
    });
    expect(checkClassEvent({ ...draft, fromSlot: 3, toSlot: null }).ok).toBe(false);
    expect(checkClassEvent({ ...draft, fromSlot: 4, toSlot: 3 }).ok).toBe(false);
    expect(checkClassEvent({ ...draft, fromSlot: 1, toSlot: 13 }).ok).toBe(false);
  });

  it('gives a late entry or an early exit its hours, never the whole day', () => {
    expect(checkClassEvent({ ...draft, kind: 'late_entry' })).toEqual({
      ok: false,
      reason: 'invalid_slots',
    });
    expect(checkClassEvent({ ...draft, kind: 'early_exit', fromSlot: 6, toSlot: 6 })).toEqual({
      ok: true,
    });
  });
});

describe('readableInClass', () => {
  const ofClass = { scope: 'class' as const, classGroupId: 'cls_a', withdrawn: false };

  it('reads what was addressed to the class or to the school', () => {
    expect(readableInClass(ofClass, 'cls_a')).toBe(true);
    expect(readableInClass(ofClass, 'cls_b')).toBe(false);
    expect(
      readableInClass({ scope: 'school', classGroupId: null, withdrawn: false }, 'cls_b'),
    ).toBe(true);
  });

  it('does not read a personal or a withdrawn communication', () => {
    expect(
      readableInClass({ scope: 'people', classGroupId: null, withdrawn: false }, 'cls_a'),
    ).toBe(false);
    expect(readableInClass({ ...ofClass, withdrawn: true }, 'cls_a')).toBe(false);
  });
});

describe('a campus communication read in class', () => {
  it('is read in the classes of its plesso only', () => {
    const notice = {
      scope: 'campus' as const,
      classGroupId: null,
      withdrawn: false,
      campusId: 'cmp_a',
    };
    expect(readableInClass(notice, 'cls_1', 'cmp_a')).toBe(true);
    expect(readableInClass(notice, 'cls_2', 'cmp_b')).toBe(false);
    expect(readableInClass(notice, 'cls_3', null)).toBe(false);
  });
});
