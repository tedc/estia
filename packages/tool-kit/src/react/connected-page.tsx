'use client';

import { Empty, ErrorNote, Loading } from '@registro/ui/blocks';
import { useEffect, useRef, useState } from 'react';
import { finishConnect } from '../register-link';
import { toolHref, useTool } from './tool';
import { ToolFrame } from './tool-frame';

/**
 * The page the register comes back to (`/collegato/`, the address the school registered): the
 * code becomes the token of the tab, then back to the page the teacher left. Only a path of the
 * tool is a place to go back to (safeReturnPath).
 */
export function ConnectedPage() {
  const tool = useTool();
  const [failure, setFailure] = useState<{ message: string; returnTo: string } | null>(null);
  // Once per page: the request is used up the first time (React runs effects twice in dev).
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const register = tool.config.register;
    if (!register) {
      setFailure({ message: 'Questa copia dello strumento non ha un registro.', returnTo: '/' });
      return;
    }
    const search = window.location.search;
    // The code is in the address: out of the history at once, whatever happens next.
    window.history.replaceState(null, '', window.location.pathname);
    void finishConnect({ register, search, storage: window.sessionStorage }).then((result) => {
      if (result.ok) window.location.replace(toolHref(tool, result.returnTo));
      else setFailure(result);
    });
  }, [tool]);

  return (
    <ToolFrame current="connected">
      <h1 className="tool-title">Collegamento al registro</h1>
      {failure ? (
        <>
          <ErrorNote error={failure.message} />
          <Empty title="Lo strumento funziona anche senza registro.">
            <a href={toolHref(tool, failure.returnTo)}>Torna allo strumento</a>
          </Empty>
        </>
      ) : (
        <Loading text="Collego lo strumento al registro…" rows={2} />
      )}
    </ToolFrame>
  );
}
