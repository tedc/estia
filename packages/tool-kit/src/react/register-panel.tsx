'use client';

import { LinkBreakIcon, PlugsConnectedIcon } from '@phosphor-icons/react';
import { Block } from '@registro/ui/blocks';
import { useTool } from './tool';
import type { useRegister } from './use-register';

const until = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { weekday: 'long', hour: '2-digit', minute: '2-digit' });

/**
 * The register, when this deployment has one: «Collega il registro» sends the teacher to the
 * consent page of the register, «Scollega» ends the access. The tool works the same without it.
 */
export function RegisterPanel({ register }: { register: ReturnType<typeof useRegister> }) {
  const tool = useTool();
  const { state } = register;
  if (state.status === 'unavailable')
    return (
      <Block title="Registro" className="tool-register">
        <p className="muted">
          Questa copia di {tool.name} non è collegata a un registro: lavora da sola, i dati restano
          tuoi.
        </p>
      </Block>
    );
  return (
    <Block title="Registro" className="tool-register">
      <div role="status" aria-live="polite">
        {state.status === 'checking' ? (
          <p className="muted">Controllo il collegamento…</p>
        ) : state.status === 'connected' ? (
          <p>
            {state.me ? (
              <>
                Collegato come <strong>{state.me.displayName}</strong> ({state.me.schoolName}), fino
                a {until(state.me.expiresAt)}.
              </>
            ) : (
              'Collegato al registro.'
            )}{' '}
            <span className="muted">I nomi restano in questa pagina, non nei file.</span>
          </p>
        ) : (
          <p className="muted">
            {state.message ? `${state.message} ` : ''}Collega il registro per avere classi e nomi
            dal registro; puoi scollegarlo quando vuoi.
          </p>
        )}
      </div>
      <div className="tool-actions">
        {state.status === 'connected' ? (
          <button type="button" className="btn line" onClick={() => void register.disconnect()}>
            <LinkBreakIcon size={16} aria-hidden="true" /> Scollega
          </button>
        ) : (
          <button
            type="button"
            className="btn line"
            disabled={state.status === 'checking'}
            onClick={() => void register.connect()}
          >
            <PlugsConnectedIcon size={16} aria-hidden="true" /> Collega il registro
          </button>
        )}
      </div>
    </Block>
  );
}
