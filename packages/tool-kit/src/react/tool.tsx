'use client';

import { createContext, type ReactNode, useContext } from 'react';
import type { ToolConfig } from '../config';

/** What an app says about itself; the kit draws the frame, the panels and the pages from it. */
export interface ToolDefinition {
  /** `timetable`, `substitutions`, `assessment`: the TOOL_KINDS of the register. */
  kind: string;
  /** «Orario», «Supplenze», «Verifica». */
  name: string;
  /** One line under the name: what the tool is for. */
  tagline: string;
  /** The scopes it asks the register for (TOOL_SCOPES of `packages/contracts`). */
  scopes: readonly string[];
  /** What the tool keeps, in plain words, for the privacy page. */
  keeps: readonly string[];
  config: ToolConfig;
}

const ToolContext = createContext<ToolDefinition | null>(null);

export function ToolProvider({ tool, children }: { tool: ToolDefinition; children: ReactNode }) {
  return <ToolContext.Provider value={tool}>{children}</ToolContext.Provider>;
}

export function useTool(): ToolDefinition {
  const tool = useContext(ToolContext);
  if (!tool) throw new Error('useTool outside ToolProvider');
  return tool;
}

/** A path of the tool with the base path of its deployment, as a plain link wants it. */
export function toolHref(tool: ToolDefinition, path: string): string {
  return `${tool.config.basePath}${path}`;
}
