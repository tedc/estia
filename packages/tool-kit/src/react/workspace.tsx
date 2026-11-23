'use client';

import type { ReactNode } from 'react';
import type { DocumentSpec } from '../document';
import { RegisterPanel } from './register-panel';
import { SavePanel } from './save-panel';
import { useTool } from './tool';
import { ToolFrame } from './tool-frame';
import { useRegister } from './use-register';
import { type ToolDocumentState, useToolDocument, useUnsavedWarning } from './use-tool-document';

/**
 * The home page of a tool: the work in the middle, saving and the register on the side, the
 * warning before leaving with work not in a file. The tool draws only the work (`children`).
 * Inside the register (TOOL-49) the tool gives its own `side`: the work is saved in the register,
 * so neither the Drive nor the file are offered as saving, and `side: null` leaves the side empty
 * (the list of the drawer, before a work is open).
 */
export function ToolWorkspace<T>({
  spec,
  titleOf,
  side,
  footnote,
  children,
}: {
  spec: DocumentSpec<T>;
  /** The title of the work, for the name of its file. */
  titleOf: (data: T) => string;
  /** In place of saving and the register: the tool's own side, or nothing (`null`). */
  side?: ((doc: ToolDocumentState<T>) => ReactNode) | null;
  /** The line of the footer about where the work lives (`ToolFrame`). */
  footnote?: string;
  children: (doc: ToolDocumentState<T>, register: ReturnType<typeof useRegister>) => ReactNode;
}) {
  const tool = useTool();
  const doc = useToolDocument(spec);
  const register = useRegister(tool);
  useUnsavedWarning(doc.changedInPage);
  return (
    <ToolFrame current="tool" footnote={footnote}>
      <div className="tool-layout">
        <section className="tool-work" aria-label={`Lavoro di ${tool.name}`}>
          {doc.ready ? children(doc, register) : null}
        </section>
        {side === undefined ? (
          <aside className="tool-side" aria-label="Salvataggio e registro">
            <SavePanel doc={doc} title={titleOf(doc.data)} />
            <RegisterPanel register={register} />
          </aside>
        ) : side && doc.ready ? (
          <aside className="tool-side" aria-label="Salvataggio nel registro">
            {side(doc)}
          </aside>
        ) : null}
      </div>
    </ToolFrame>
  );
}
