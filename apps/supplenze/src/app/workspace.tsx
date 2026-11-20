'use client';

import { ToolWorkspace } from '@registro/tool-kit/react';
import { substitutionsFile } from '../tool';
import { Dashboard } from './dashboard';

/** The work of «Supplenze»: the dashboard of the day, saving and the register on the side. */
export function Workspace() {
  return (
    <ToolWorkspace spec={substitutionsFile} titleOf={(w) => w.title || 'supplenze'}>
      {(doc, register) => <Dashboard doc={doc} register={register} />}
    </ToolWorkspace>
  );
}
