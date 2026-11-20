import { TOOL_SCOPES } from '@registro/contracts';
import { readDocument, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { ConnectedPage, HelpPage, PrivacyPage, ToolProvider } from '@registro/tool-kit/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { substitutionsFile, tool } from './tool';

const render = (page: React.ReactNode) =>
  renderToStaticMarkup(<ToolProvider tool={tool}>{page}</ToolProvider>);

describe('Supplenze', () => {
  it('asks the register only for the scopes of the substitutions', () => {
    expect(tool.kind).toBe('substitutions');
    expect(tool.scopes).toEqual(TOOL_SCOPES.substitutions);
  });

  it('works alone when the deployment sets nothing', () => {
    expect(tool.config).toEqual({ register: null, googleClientId: null, basePath: '' });
  });

  it('has its help and privacy pages, in the frame of the tools', () => {
    const help = render(<HelpPage />);
    expect(help).toContain('<h1 class="tool-title">Aiuto: Supplenze</h1>');
    expect(help).toContain('aria-current="page"');
    expect(help).toContain('href="#main"');
    const privacy = render(<PrivacyPage />);
    expect(privacy).toContain('Privacy: Supplenze');
    expect(privacy).toContain('Mai voti o dati delle famiglie.');
    // Without a register nor Google, the page does not talk about them.
    expect(privacy).not.toContain('drive.file');
    expect(render(<ConnectedPage />)).toContain('Collegamento al registro');
  });

  it('saves and opens its own files, and opens the files of version 1 migrated', () => {
    const work = { ...substitutionsFile.empty(), title: 'Supplenze di lunedì' };
    const text = serializeDocument(wrapDocument(substitutionsFile, work));
    expect(readDocument(substitutionsFile, text)).toMatchObject({
      ok: true,
      migrated: false,
      document: { tool: 'substitutions', version: 2, data: { title: 'Supplenze di lunedì' } },
    });
    const old = JSON.stringify({
      format: 'estia-tool',
      tool: 'substitutions',
      version: 1,
      savedAt: '2026-11-19T08:00:00.000Z',
      data: { title: 'Vecchio lavoro' },
    });
    expect(readDocument(substitutionsFile, old)).toMatchObject({
      ok: true,
      migrated: true,
      document: { version: 2, data: { title: 'Vecchio lavoro', days: {} } },
    });
  });
});
