'use client';

import {
  type RegisterState,
  type ToolDocumentState,
  ToolFrame,
  ToolWorkspace,
} from '@registro/tool-kit/react';
import { Loading } from '@registro/ui/blocks';
import { type AssessmentWork, assessmentFile } from '../work';
import { InsideWorkspace, useInside } from './inside';
import { Composer, useOutsideGateway } from './workspace';

function AloneComposer({
  doc,
  register,
}: {
  doc: ToolDocumentState<AssessmentWork>;
  register: { state: RegisterState };
}) {
  return <Composer doc={doc} gateway={useOutsideGateway(register)} />;
}

/**
 * «Verifica»: the sheet in the middle as it will print, the panel of the exercise beside it.
 * Inside the register (a session answers) the teacher's tests are in the drawer of the register
 * (TOOL-49); alone, in the browser, in files and in Drive, as always.
 */
export function Workspace() {
  const where = useInside();
  if (where.status === 'probing')
    return (
      <ToolFrame current="tool">
        <Loading text="Mi collego al registro…" rows={3} />
      </ToolFrame>
    );
  if (where.status === 'inside') return <InsideWorkspace inside={where.inside} />;
  return (
    <ToolWorkspace spec={assessmentFile} titleOf={(w) => w.paper.header.title || 'verifica'}>
      {(doc, register) => <AloneComposer doc={doc} register={register} />}
    </ToolWorkspace>
  );
}
