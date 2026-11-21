/** An item of the menu, as far as its name and address go. */
export interface NamedLink {
  href: string;
  label: string;
}

/**
 * The name of the page from the menu, for the heading shown while the page has none of its own
 * (A11Y-2): the item of the path, else the closest item above it, else the register.
 */
export function pageNameOf(
  groups: readonly { items: readonly NamedLink[] }[],
  path: string,
): string {
  let best: NamedLink | null = null;
  for (const item of groups.flatMap((g) => g.items)) {
    if (item.href === path) return item.label;
    if (path.startsWith(`${item.href}/`) && (!best || item.href.length > best.href.length))
      best = item;
  }
  return best?.label ?? 'Registro elettronico';
}
