import { type ClientScope, TOOL_KINDS, TOOL_SCOPES, type ToolKind } from './client-access';

/**
 * Which tool of this repository a client registered by the school is (TOOL-3), from the scopes
 * the school gave it: the kind whose scopes hold all of them. A client asking for scopes of two
 * tools, or none, is one the school added (`null`).
 */
export function toolKindOf(scopes: readonly ClientScope[]): ToolKind | null {
  if (scopes.length === 0) return null;
  return TOOL_KINDS.find((kind) => scopes.every((s) => TOOL_SCOPES[kind].includes(s))) ?? null;
}

/**
 * The page that opens a tool, from the address it is registered to come back to: the tools of
 * this repository come back to `‹home›/collegato/` (packages/tool-kit, `redirectUriOf`), so the
 * home is what comes before; any other tool opens at the root of its address. Null when the
 * address is not one (the school wrote it before the checks).
 */
export function toolHomeOf(redirectUri: string): string | null {
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return null;
  }
  const connected = /\/collegato\/?$/;
  if (connected.test(url.pathname)) return `${url.origin}${url.pathname.replace(connected, '/')}`;
  return `${url.origin}/`;
}
