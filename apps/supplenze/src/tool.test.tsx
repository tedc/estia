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

  it('saves and opens its own files', () => {
    const text = serializeDocument(
      wrapDocument(substitutionsFile, { title: 'Supplenze di lunedì' }),
    );
    expect(readDocument(substitutionsFile, text)).toMatchObject({
      ok: true,
      document: { tool: 'substitutions', version: 1, data: { title: 'Supplenze di lunedì' } },
    });
  });
});
