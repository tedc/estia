import { describe, expect, it } from 'vitest';
import { pageNameOf } from './page-name';

const groups = [
  {
    items: [
      { href: '/oggi', label: 'Oggi' },
      { href: '/comunicazioni', label: 'Comunicazioni' },
      { href: '/segreteria', label: 'Cruscotto' },
      { href: '/segreteria/studenti', label: 'Studenti' },
    ],
  },
];

describe('the heading a page has while it loads (A11Y-2)', () => {
  it('takes the name of the menu item, or of the closest one above', () => {
    expect(pageNameOf(groups, '/oggi')).toBe('Oggi');
    expect(pageNameOf(groups, '/comunicazioni/com_1')).toBe('Comunicazioni');
    expect(pageNameOf(groups, '/segreteria/studenti/stu_1')).toBe('Studenti');
    expect(pageNameOf(groups, '/oggix')).toBe('Registro elettronico');
    expect(pageNameOf(groups, '/studenti/stu_1')).toBe('Registro elettronico');
  });
});
