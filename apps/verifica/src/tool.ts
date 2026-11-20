import { TOOL_SCOPES } from '@registro/contracts';
import { type DocumentSpec, parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

/**
 * «Verifica»: the composer and corrector of tests (TOOL-4 fills it). The settings of this deployment come from
 * the environment at build time (`.env.example` in this folder): without them the tool works
 * alone. A wrong value stops the build.
 */
export const config = parseToolConfig({
  registerApiUrl: process.env.NEXT_PUBLIC_REGISTER_API_URL,
  registerWebUrl: process.env.NEXT_PUBLIC_REGISTER_WEB_URL,
  registerClientId: process.env.NEXT_PUBLIC_REGISTER_CLIENT_ID,
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
});

export const tool: ToolDefinition = {
  kind: 'assessment',
  name: 'Verifica',
  tagline: 'Comporre, stampare e correggere le verifiche',
  scopes: TOOL_SCOPES.assessment,
  keeps: [
    'Il titolo del lavoro e, quando arriverà il compositore, il testo della verifica, le domande e la griglia di correzione che scrivi tu.',
    'I nomi degli studenti arrivano dal registro solo per la correzione e restano nella pagina: mai nei file.',
  ],
  config,
};

/** The work of the tool. Version 1: only the title, until the composer arrives (TOOL-4). */
export interface AssessmentWork {
  title: string;
}

export const assessmentFile: DocumentSpec<AssessmentWork> = {
  tool: 'assessment',
  version: 1,
  empty: () => ({ title: '' }),
  parse: (data) =>
    data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
      ? { title: (data as AssessmentWork).title }
      : null,
};
