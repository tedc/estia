'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import { ToolWorkspace } from '@registro/tool-kit/react';
import { Empty } from '@registro/ui/blocks';
import { assessmentFile } from '../tool';

/** The work of «Verifica»: for now its title, the composer comes with TOOL-4. */
export function Workspace() {
  return (
    <ToolWorkspace spec={assessmentFile} titleOf={(w) => w.title || 'verifica'}>
      {(doc) => (
        <>
          <h1 className="tool-title">{doc.data.title || 'Nuova verifica'}</h1>
          <label className="field no-print">
            Titolo del lavoro
            <input
              value={doc.data.title}
              maxLength={120}
              placeholder="Per esempio: Verifica sul Rinascimento, 3ª A"
              onChange={(e) => {
                const title = e.currentTarget.value;
                doc.update((w) => ({ ...w, title }));
              }}
            />
          </label>
          <Empty title="Il compositore della verifica arriva qui.">
            Il foglio al centro, leggibile anche per DSA, da stampare; poi la correzione con i voti
            proposti al registro, dove li confermi tu (scheda TOOL-4).
          </Empty>
          <div className="tool-actions no-print">
            <button type="button" className="btn line" onClick={() => window.print()}>
              <PrinterIcon size={16} aria-hidden="true" /> Stampa
            </button>
          </div>
        </>
      )}
    </ToolWorkspace>
  );
}
