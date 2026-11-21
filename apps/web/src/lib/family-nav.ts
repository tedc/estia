/** An entry of the menu or of the tab bar. */
export interface NavItem {
  href: string;
  label: string;
  count?: number | string;
  /** What the count counts, singular and plural, read after it («, 3 cose da fare»). */
  countOf?: readonly [string, string];
  alert?: boolean;
  /** Also current on deeper paths. */
  prefix?: boolean;
}

/**
 * The family pages opened most, defined once: the menu, the tab bar of the phone and the h1 of
 * each page use these names (WCAG 3.2.4, consistent identification).
 */
export function familyTabs(base: string): NavItem[] {
  return [
    { href: base, label: 'Oggi' },
    { href: `${base}/andamento`, label: 'Andamento', prefix: true },
    { href: `${base}/assenze`, label: 'Assenze', prefix: true },
    { href: `${base}/agenda`, label: 'Agenda', prefix: true },
  ];
}

/** The tab bar of the phone: the family pages above and the school's communications. */
export function familyTabbar(base: string): NavItem[] {
  return [...familyTabs(base), { href: '/comunicazioni', label: 'Comunicazioni', prefix: true }];
}

/** Whether an entry is the page on screen: its own path, or a path below it with `prefix`. */
export function isCurrent(item: NavItem, pathname: string): boolean {
  return pathname === item.href || Boolean(item.prefix && pathname.startsWith(`${item.href}/`));
}
