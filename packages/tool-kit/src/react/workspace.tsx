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
 */
export function ToolWorkspace<T>({
  spec,
  titleOf,
  children,
}: {
  spec: DocumentSpec<T>;
  /** The title of the work, for the name of its file. */
  titleOf: (data: T) => string;
  children: (doc: ToolDocumentState<T>, register: ReturnType<typeof useRegister>) => ReactNode;
}) {
  const tool = useTool();
  const doc = useToolDocument(spec);
  const register = useRegister(tool);
  useUnsavedWarning(doc.changedInPage);
  return (
    <ToolFrame current="tool">
      <div className="tool-layout">
        <section className="tool-work" aria-label={`Lavoro di ${tool.name}`}>
          {doc.ready ? children(doc, register) : null}
        </section>
        <aside className="tool-side" aria-label="Salvataggio e registro">
          <SavePanel doc={doc} title={titleOf(doc.data)} />
          <RegisterPanel register={register} />
        </aside>
      </div>
    </ToolFrame>
  );
}
