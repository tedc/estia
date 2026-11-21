import { describe, expect, it } from 'vitest';
import { familyTabbar, familyTabs, isCurrent } from './family-nav';

describe('family navigation (A11Y-13, WCAG 3.2.4)', () => {
  it('names each page once: the menu and the tab bar say the same as the h1', () => {
    const base = '/famiglia/stu_1';
    const menu = familyTabs(base).map((i) => i.label);
    const bar = familyTabbar(base).map((i) => i.label);
    // The h1 of andamento, assenze, agenda; communications for the last tab.
    expect(menu).toEqual(['Oggi', 'Andamento', 'Assenze', 'Agenda']);
    expect(bar).toEqual([...menu, 'Comunicazioni']);
  });

  it('marks the tab of a page below it, not only of its own path', () => {
    const [today, , , agenda] = familyTabs('/famiglia/stu_1');
    const comms = familyTabbar('/famiglia/stu_1').at(-1);
    if (!today || !agenda || !comms) throw new Error('tabs missing');
    expect(isCurrent(agenda, '/famiglia/stu_1/agenda')).toBe(true);
    expect(isCurrent(agenda, '/famiglia/stu_1/agenda/2026-11-20')).toBe(true);
    expect(isCurrent(comms, '/comunicazioni/com_1')).toBe(true);
    // «Oggi» is the home of the student: the other pages are not part of it.
    expect(isCurrent(today, '/famiglia/stu_1/agenda')).toBe(false);
  });
});
