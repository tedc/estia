'use client';

import { ToolFrame, ToolWorkspace } from '@registro/tool-kit/react';
import { Loading } from '@registro/ui/blocks';
import { ToastProvider } from '@registro/ui/toast';
import { lessonFile } from '../../editor/lesson-file';
import { InsideScrivi, useInside } from '../drawer/inside';
import { Editor } from './editor';

/**
 * «Scrivi»: the editor of a presentation (LEZ-11). Alone, the work is the presentation in the tools'
 * envelope (`lessonFile`): `ToolWorkspace` keeps every change in the browser and saves to a file or to
 * Drive. Inside the register (a session answers, LEZ-7) it opens on the teacher's lessons in the
 * drawer, and «Salva» makes a version there.
 */
export function Scrivi() {
  // The toasts of the saving panel, only here: the wall and the Regia keep no toast area.
  return (
    <ToastProvider>
      <Where />
    </ToastProvider>
  );
}

function Where() {
  const where = useInside();
  if (where.status === 'probing')
    return (
      <ToolFrame current="tool">
        <Loading text="Mi collego al registro…" rows={3} />
      </ToolFrame>
    );
  if (where.status === 'inside') return <InsideScrivi inside={where.inside} />;
  return (
    <ToolWorkspace spec={lessonFile} titleOf={(d) => d.title || 'lezione'}>
      {(doc) => <Editor doc={doc} />}
    </ToolWorkspace>
  );
}
