import { TOOL_SCOPES } from '@registro/contracts';
import { emptyWorkbook } from '@registro/domain/src/timetable-workbook';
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
    const work = { ...emptyWorkbook(), title: 'Orario 2026/27' };
    const text = serializeDocument(wrapDocument(timetableFile, work));
    expect(readDocument(timetableFile, text)).toMatchObject({
      ok: true,
      document: { tool: 'timetable', version: 2, data: work },
    });
  });

  it('opens a file of version 1 (only the title) as an empty work with that title', () => {
    const old = JSON.stringify({
      format: 'estia-tool',
      tool: 'timetable',
      version: 1,
      savedAt: '2026-11-19T10:00:00.000Z',
      data: { title: 'Orario vecchio' },
    });
    const read = readDocument(timetableFile, old);
    expect(read).toMatchObject({ ok: true, migrated: true });
    if (read.ok)
      expect(read.document.data).toEqual({ ...emptyWorkbook(), title: 'Orario vecchio' });
  });

  it('refuses a damaged work with its reason', () => {
    const bad = serializeDocument(
      wrapDocument(timetableFile, { ...emptyWorkbook(), posts: [{ id: 'x' }] } as never),
    );
    expect(readDocument(timetableFile, bad)).toMatchObject({ ok: false, reason: 'invalid' });
  });
});
