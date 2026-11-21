import { describe, expect, it } from 'vitest';
import { toolHomeOf, toolKindOf } from './tool-catalogue';

describe('the tools of the school (TOOL-3)', () => {
  it('knows a tool of the repository by the scopes the school gave it', () => {
    expect(toolKindOf(['assessments.read', 'grade_proposals.write'])).toBe('assessment');
    expect(toolKindOf(['assessments.read'])).toBe('assessment');
    expect(toolKindOf(['substitutions.read'])).toBe('substitutions');
    expect(toolKindOf(['timetable.read', 'timetable_proposals.write'])).toBe('timetable');
    expect(toolKindOf(['assessments.read', 'timetable.read'])).toBeNull();
    expect(toolKindOf([])).toBeNull();
  });

  it('opens a tool where it lives, before its page of return', () => {
    expect(toolHomeOf('https://orario.example.it/estia-orario/collegato/')).toBe(
      'https://orario.example.it/estia-orario/',
    );
    expect(toolHomeOf('http://localhost:3012/collegato')).toBe('http://localhost:3012/');
    expect(toolHomeOf('https://altro.example.it/oauth/callback')).toBe('https://altro.example.it/');
    expect(toolHomeOf('non un indirizzo')).toBeNull();
  });
});
