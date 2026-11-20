'use client';

import { useEffect, useState } from 'react';

/**
 * False in the HTML from the server and until React runs in the browser, then true. A form that
 * sends credentials keeps its button off until then (SEC-13): sent before React is ready, the
 * browser would submit it by itself, and without `method="post"` the password would end in the
 * address, in the history and in the logs.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

/**
 * Takes away from the address the fields of a form that went out before React was ready
 * (`?email=…&password=…`): they leave the bar and the history at once.
 */
export function dropFromAddress(names: readonly string[]): void {
  const url = new URL(window.location.href);
  const before = url.search;
  for (const name of names) url.searchParams.delete(name);
  if (url.search !== before)
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
}
