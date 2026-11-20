import { TOOL_SCOPES } from '@registro/contracts';
import { readDocument, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { ConnectedPage, HelpPage, PrivacyPage, ToolProvider } from '@registro/tool-kit/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { timetableFile, tool } from './tool';

const render = (page: React.ReactNode) =>
  renderToStaticMarkup(<ToolProvider tool={tool}>{page}</ToolProvider>);

describe('Orario', () => {
  it('asks the register only for the scopes of the timetable', () => {
    expect(tool.kind).toBe('timetable');
    expect(tool.scopes).toEqual(TOOL_SCOPES.timetable);
  });

  it('works alone when the deployment sets nothing', () => {
    expect(tool.config).toEqual({ register: null, googleClientId: null, basePath: '' });
  });

  it('has its help and privacy pages, in the frame of the tools', () => {
    const help = render(<HelpPage />);
    expect(help).toContain('<h1 class="tool-title">Aiuto: Orario</h1>');
    expect(help).toContain('aria-current="page"');
    expect(help).toContain('href="#main"');
    const privacy = render(<PrivacyPage />);
    expect(privacy).toContain('Privacy: Orario');
    expect(privacy).toContain('Mai voti, assenze o dati delle famiglie.');
    // Without a register nor Google, the page does not talk about them.
    expect(privacy).not.toContain('drive.file');
    expect(render(<ConnectedPage />)).toContain('Collegamento al registro');
  });

  it('saves and opens its own files', () => {
    const text = serializeDocument(wrapDocument(timetableFile, { title: 'Orario 2026/27' }));
    expect(readDocument(timetableFile, text)).toMatchObject({
      ok: true,
      document: { tool: 'timetable', version: 1, data: { title: 'Orario 2026/27' } },
    });
  });
});
