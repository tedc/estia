import { TOOL_SCOPES } from '@registro/contracts';
import { parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

export { type AssessmentWork, assessmentFile } from './work';

/**
 * «Verifica»: the composer and corrector of tests (TOOL-4). The settings of this deployment come
 * from the environment at build time (`.env.example` in this folder): without them the tool
 * works alone. A wrong value stops the build.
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
  kind: 'assessment',
  name: 'Verifica',
  tagline: 'Comporre, stampare e correggere le verifiche',
  scopes: TOOL_SCOPES.assessment,
  keeps: [
    'Il testo della verifica, le domande, le risposte giuste, la griglia dai punti al voto e gli elaborati corretti, numerati («Elaborato 3»), senza nomi.',
    'I nomi degli studenti arrivano dal registro solo per mandare i voti e restano nella pagina: mai nei file.',
  ],
  config,
};
