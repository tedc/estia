import { parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

/**
 * «Lezioni»: slide lessons, prepared, projected and handed out (plan docs/plans/2026-11-21-lezioni.md).
 * The settings of this deployment come from the environment at build time (`.env.example`): without
 * them the tool works alone. Inside the register (published with `NEXT_PUBLIC_REGISTER_SESSION_API_URL`
 * and a session answering) «Scrivi» saves in the teacher's drawer (LEZ-7, TOOL-48).
 */
export const config = parseToolConfig({
  registerApiUrl: process.env.NEXT_PUBLIC_REGISTER_API_URL,
  registerWebUrl: process.env.NEXT_PUBLIC_REGISTER_WEB_URL,
  registerClientId: process.env.NEXT_PUBLIC_REGISTER_CLIENT_ID,
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
});

/**
 * Published inside the register (TOOL-3): the API of the register, called with the session of
 * whoever is signed in, no OAuth. Only an https address, or http on this computer.
 */
export function insideRegisterApi(
  value = process.env.NEXT_PUBLIC_REGISTER_SESSION_API_URL,
): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:' || (url.protocol === 'http:' && local))
      return url.toString().replace(/\/+$/, '');
  } catch {
    // falls through
  }
  throw new Error(
    'NEXT_PUBLIC_REGISTER_SESSION_API_URL: serve un indirizzo https (o http locale).',
  );
}

export const sessionApiUrl = insideRegisterApi();

export const tool: ToolDefinition = {
  kind: 'lessons',
  name: 'Lezioni',
  tagline: 'Le lezioni a slide: preparale, proiettale, consegnale',
  scopes: [],
  keeps: [
    'Le presentazioni che scrivi: slide, immagini con licenza e fonte, le tue note per la Regia.',
    'Mai voti, assenze, nomi di studenti o dati delle famiglie.',
  ],
  config,
};
