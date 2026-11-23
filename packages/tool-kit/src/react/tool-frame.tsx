'use client';

import type { ReactNode } from 'react';
import { toolHref, useTool } from './tool';

/**
 * The frame of every tool: skip link, the name with its line, the three pages (the tool, help,
 * privacy), the main area, a footer with the licence. The look is the tool's (`.tool-*` classes in
 * its own stylesheet); the structure and the accessibility are the same everywhere.
 */
export function ToolFrame({
  current,
  aside,
  footnote = 'Funziona da solo, nel tuo browser.',
  children,
}: {
  current: 'tool' | 'help' | 'privacy' | 'connected';
  /** On the right of the header: the save and register state. */
  aside?: ReactNode;
  /** After the licence, where the work lives: alone in the browser, or inside the register. */
  footnote?: string;
  children: ReactNode;
}) {
  const tool = useTool();
  const links = [
    ['tool', '/', tool.name],
    ['help', '/aiuto/', 'Aiuto'],
    ['privacy', '/privacy/', 'Privacy'],
  ] as const;
  return (
    <>
      <a className="skip" href="#main">
        Vai al contenuto
      </a>
      <header className="tool-head">
        <div className="tool-brand">
          <a href={toolHref(tool, '/')} className="tool-name">
            {tool.name}
          </a>
          <span className="tool-tagline">{tool.tagline}</span>
        </div>
        <nav aria-label="Pagine dello strumento" className="tool-nav">
          {links.map(([key, path, label]) => (
            <a
              key={key}
              href={toolHref(tool, path)}
              aria-current={current === key ? 'page' : undefined}
            >
              {label}
            </a>
          ))}
        </nav>
        {aside ? <div className="tool-aside">{aside}</div> : null}
      </header>
      <main id="main" className="tool-main" tabIndex={-1}>
        {children}
      </main>
      <footer className="tool-foot">
        <span>
          {tool.name} di Estia, software libero (AGPL-3.0). {footnote}
        </span>
      </footer>
    </>
  );
}
