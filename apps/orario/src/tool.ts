import { TOOL_SCOPES } from '@registro/contracts';
import { emptyWorkbook, type TimetableWorkbook } from '@registro/domain/src/timetable-workbook';
import { type DocumentSpec, parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';
import { migrateWorkbook, parseWorkbook } from './work-file';

/**
 * «Orario»: the timetable generator (TOOL-1). The settings of this deployment come from the
 * environment at build time (`.env.example` in this folder): without them the tool works alone.
 * A wrong value stops the build.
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
    'Classi, plessi, materie, docenti (nome e, se vuoi, email), aule, cattedre con le ore, vincoli e desiderata che scrivi o importi, e l’orario generato.',
    'Mai voti, assenze o dati delle famiglie.',
  ],
  config,
};

export type TimetableWork = TimetableWorkbook;

/** Version 2: the whole work of the generator (version 1 had only the title). */
export const timetableFile: DocumentSpec<TimetableWork> = {
  tool: 'timetable',
  version: 2,
  empty: emptyWorkbook,
  parse: parseWorkbook,
  migrate: migrateWorkbook,
};
