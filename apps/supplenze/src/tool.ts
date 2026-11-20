import { TOOL_SCOPES } from '@registro/contracts';
import { type DocumentSpec, parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

/**
 * «Supplenze»: the substitutions dashboard (TOOL-2 fills it). The settings of this deployment come from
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
  kind: 'substitutions',
  name: 'Supplenze',
  tagline: 'Le supplenze del giorno, ora per ora',
  scopes: TOOL_SCOPES.substitutions,
  keeps: [
    'Il titolo del lavoro e, quando arriverà il cruscotto, assenti, docenti a disposizione e sostituzioni del giorno, senza i motivi delle assenze.',
    'Mai voti o dati delle famiglie.',
  ],
  config,
};

/** The work of the tool. Version 1: only the title, until the dashboard arrives (TOOL-2). */
export interface SubstitutionsWork {
  title: string;
}

export const substitutionsFile: DocumentSpec<SubstitutionsWork> = {
  tool: 'substitutions',
  version: 1,
  empty: () => ({ title: '' }),
  parse: (data) =>
    data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
      ? { title: (data as SubstitutionsWork).title }
      : null,
};
