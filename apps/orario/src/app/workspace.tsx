'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import { ToolWorkspace } from '@registro/tool-kit/react';
import { Empty } from '@registro/ui/blocks';
import { timetableFile } from '../tool';

/** The work of «Orario»: for now its title, the generator comes with TOOL-1. */
export function Workspace() {
  return (
    <ToolWorkspace spec={timetableFile} titleOf={(w) => w.title || 'orario'}>
      {(doc) => (
        <>
          <h1 className="tool-title">{doc.data.title || 'Nuovo orario'}</h1>
          <label className="field no-print">
            Titolo del lavoro
            <input
              value={doc.data.title}
              maxLength={120}
              placeholder="Per esempio: Orario 2026/27, sede centrale"
              onChange={(e) => {
                const title = e.currentTarget.value;
                doc.update((w) => ({ ...w, title }));
              }}
            />
          </label>
          <Empty title="Il generatore dell’orario arriva qui.">
            Classi, materie, cattedre, ore e vincoli, poi l’orario proposto da stampare o da mandare
            al registro (scheda TOOL-1).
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
