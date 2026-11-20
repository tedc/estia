'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  type Connection,
  currentConnection,
  disconnect as endConnection,
  forgetConnection,
  redirectUriOf,
  registerClient,
  startConnect,
  type TabStorage,
} from '../register-link';
import type { ToolDefinition } from './tool';

/** Who the tool works for, as `GET /client/me` answers (`ClientMeSchema`). */
export interface RegisterIdentity {
  displayName: string;
  schoolName: string;
  clientName: string;
  scopes: string[];
  expiresAt: string;
}

export type RegisterState =
  /** This deployment has no register: the tool works alone. */
  | { status: 'unavailable' }
  | { status: 'checking' }
  | { status: 'disconnected'; message?: string }
  | { status: 'connected'; connection: Connection; me: RegisterIdentity | null };

function tabStore(): TabStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** «Collega il registro» and «Scollega», the same for every tool. */
export function useRegister(tool: ToolDefinition) {
  const register = tool.config.register;
  const [state, setState] = useState<RegisterState>(
    register ? { status: 'checking' } : { status: 'unavailable' },
  );

  const refresh = useCallback(async () => {
    const storage = tabStore();
    if (!register || !storage) return;
    const connection = currentConnection(register, storage);
    if (!connection) {
      setState({ status: 'disconnected' });
      return;
    }
    setState({ status: 'connected', connection, me: null });
    try {
      const answer = await registerClient(register, connection).get('/client/me');
      if (answer.ok)
        setState({ status: 'connected', connection, me: answer.data as RegisterIdentity });
      else if (answer.status === 401) {
        forgetConnection(register, storage);
        setState({ status: 'disconnected', message: answer.error.message });
      }
    } catch {
      // Offline: the token is still there, the name comes back with the network.
    }
  }, [register]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const connect = useCallback(async () => {
    const storage = tabStore();
    if (!register || !storage) return;
    const url = await startConnect({
      register,
      redirectUri: redirectUriOf(window.location.origin, tool.config.basePath),
      scopes: tool.scopes,
      returnTo:
        window.location.pathname.slice(tool.config.basePath.length) + window.location.search,
      storage,
    });
    window.location.assign(url);
  }, [register, tool]);

  const disconnect = useCallback(async () => {
    const storage = tabStore();
    if (!register || !storage) return;
    const { revoked } = await endConnection({ register, storage });
    setState({
      status: 'disconnected',
      message: revoked
        ? 'Scollegato: il registro ha chiuso l’accesso dello strumento.'
        : 'Scollegato da questa scheda. Il registro non risponde: l’accesso finisce comunque alla sua scadenza, o revocalo da «Strumenti collegati».',
    });
  }, [register]);

  return { state, connect, disconnect, refresh };
}
