/**
 * Where to go back after the register answers: a page of the tool itself, never another site
 * (an open redirect would hand the teacher to anyone). Only a path of the same origin passes;
 * everything else falls back to the home page of the tool.
 */
export function safeReturnPath(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || raw.length > 500) return fallback;
  // `//host` and `/\host` are other sites to a browser; a scheme or a control character too.
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return fallback;
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what we refuse.
  if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
  try {
    const url = new URL(raw, 'https://tool.invalid');
    if (url.origin !== 'https://tool.invalid') return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
