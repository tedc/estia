'use client';

import { type RefObject, useEffect, useRef } from 'react';

/**
 * Moves focus to an element that may appear only after the next render or after a reload
 * (WCAG 2.4.3): `find` is asked again every 50 ms, for about two seconds, until it answers with
 * an element in the page. Returns a function that stops trying.
 */
export function focusWhenReady(
  find: () => HTMLElement | null | undefined,
  { tries = 40, every = 50 }: { tries?: number; every?: number } = {},
): () => void {
  let left = tries;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const step = () => {
    const el = find();
    if (el?.isConnected) {
      el.focus();
      return;
    }
    left -= 1;
    if (left > 0) timer = setTimeout(step, every);
  };
  timer = setTimeout(step, 0);
  return () => clearTimeout(timer);
}

/**
 * A part of the page that opens in place (a form under a button): when it opens, focus goes to
 * its first field; when it closes, back to the button that opened it. Put `opener` on the button
 * and `first` on the first field.
 */
export function useDisclosureFocus<
  O extends HTMLElement = HTMLButtonElement,
  F extends HTMLElement = HTMLElement,
>(open: boolean): { opener: RefObject<O | null>; first: RefObject<F | null> } {
  const opener = useRef<O | null>(null);
  const first = useRef<F | null>(null);
  const was = useRef(open);
  useEffect(() => {
    if (open === was.current) return;
    was.current = open;
    return focusWhenReady(() => (open ? first.current : opener.current));
  }, [open]);
  return { opener, first };
}
