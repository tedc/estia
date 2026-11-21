/**
 * Where to go back after signing in: a page of this site only (`?dopo=`), so a link cannot send
 * someone to another site right after they entered. Anything else falls back to the home page.
 */
export function returnTo(raw: string | null | undefined, origin: string): string {
  if (!raw || !raw.startsWith('/') || raw.includes('\\')) return '/';
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return '/';
    // The sign-in page itself would loop.
    if (url.pathname.startsWith('/accedi')) return '/';
    return url.pathname + url.search + url.hash;
  } catch {
    return '/';
  }
}

/** The sign-in page that brings back here: used when the session is missing. */
export function signInPath(current: string): string {
  return current === '/' || current.startsWith('/accedi')
    ? '/accedi'
    : `/accedi?dopo=${encodeURIComponent(current)}`;
}

/** The school picker that brings back here once a school is chosen. */
export function pickerPath(current: string): string {
  return current === '/' || current.startsWith('/accedi')
    ? '/'
    : `/?dopo=${encodeURIComponent(current)}`;
}
