'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import { ToolWorkspace } from '@registro/tool-kit/react';
import { Empty } from '@registro/ui/blocks';
import { substitutionsFile } from '../tool';

/** The work of «Supplenze»: for now its title, the dashboard comes with TOOL-2. */
export function Workspace() {
  return (
    <ToolWorkspace spec={substitutionsFile} titleOf={(w) => w.title || 'supplenze'}>
      {(doc) => (
        <>
          <h1 className="tool-title">{doc.data.title || 'Supplenze del giorno'}</h1>
          <label className="field no-print">
            Titolo del lavoro
            <input
              value={doc.data.title}
              maxLength={120}
              placeholder="Per esempio: Supplenze di lunedì 23 novembre"
              onChange={(e) => {
                const title = e.currentTarget.value;
                doc.update((w) => ({ ...w, title }));
              }}
            />
          </label>
          <Empty title="Il cruscotto delle supplenze arriva qui.">
            Assenti dell’ora, docenti a disposizione, sostituzioni proposte e il foglio del giorno
            da stampare per chi lavora su carta (scheda TOOL-2).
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
