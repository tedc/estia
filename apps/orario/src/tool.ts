import { TOOL_SCOPES } from '@registro/contracts';
import { type DocumentSpec, parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

/**
 * «Orario»: the timetable generator (TOOL-1 fills it). The settings of this deployment come from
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
  kind: 'timetable',
  name: 'Orario',
  tagline: 'Il generatore dell’orario della scuola',
  scopes: TOOL_SCOPES.timetable,
  keeps: [
    'Il titolo del lavoro e, quando arriverà il generatore, classi, materie, cattedre, ore e vincoli che scrivi tu.',
    'Mai voti, assenze o dati delle famiglie.',
  ],
  config,
};

/** The work of the tool. Version 1: only the title, until the generator arrives (TOOL-1). */
export interface TimetableWork {
  title: string;
}

export const timetableFile: DocumentSpec<TimetableWork> = {
  tool: 'timetable',
  version: 1,
  empty: () => ({ title: '' }),
  parse: (data) =>
    data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
      ? { title: (data as TimetableWork).title }
      : null,
};
