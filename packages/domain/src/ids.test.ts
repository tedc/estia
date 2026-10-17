import { describe, expect, it } from 'vitest';
import { isId, newId } from './ids';

describe('newId', () => {
  it('prefixes the entity and validates', () => {
    const id = newId('student');
    expect(id.startsWith('stu_')).toBe(true);
    expect(isId('student', id)).toBe(true);
  });

  it('never validates an id of another entity', () => {
    expect(isId('school', newId('student'))).toBe(false);
  });

  it('rejects malformed bodies', () => {
    expect(isId('student', 'stu_short')).toBe(false);
    expect(isId('student', 'stu_IIIIIIIIIIIIIIIIIIII')).toBe(false);
  });

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId('grade')));
    expect(ids.size).toBe(1000);
  });
});
