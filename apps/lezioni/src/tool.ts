import { parseToolConfig } from '@registro/tool-kit';
import type { ToolDefinition } from '@registro/tool-kit/react';

/**
 * «Lezioni»: slide lessons, prepared, projected and handed out (plan docs/plans/2026-11-21-lezioni.md).
 * The settings of this deployment come from the environment at build time (`.env.example`): without
 * them the tool works alone. Inside the register it will save in the teacher's drawer (LEZ-7, TOOL-48):
 * until then it asks the register for nothing.
 */
export const config = parseToolConfig({
  registerApiUrl: process.env.NEXT_PUBLIC_REGISTER_API_URL,
  registerWebUrl: process.env.NEXT_PUBLIC_REGISTER_WEB_URL,
  registerClientId: process.env.NEXT_PUBLIC_REGISTER_CLIENT_ID,
  googleClientId: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  basePath: process.env.NEXT_PUBLIC_BASE_PATH,
});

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
