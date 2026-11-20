'use client';

import { CoverDashboardSchema } from '@registro/contracts';
import type { DayCover } from '@registro/domain/src/cover-day';
import { registerClient } from '@registro/tool-kit';
import type { RegisterState } from '@registro/tool-kit/react';
import { useEffect, useState } from 'react';
import { coverOfRegister } from '../day';
import { config } from '../tool';

export type RegisterCover =
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; cover: DayCover; sheetSignatures: boolean };

/**
 * The register's cover dashboard of a day (`GET /client/cover`), when the tool is connected and
 * the source on screen is the register: the same engine, with the school's own data. Kept only in
 * this page, never in the file of the work.
 */
export function useRegisterCover(
  state: RegisterState,
  date: string,
  on: boolean,
  reloadKey: number,
): RegisterCover {
  const [result, setResult] = useState<RegisterCover>({ status: 'off' });
  const register = config.register;
  const connection = state.status === 'connected' ? state.connection : null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: «Aggiorna» bumps reloadKey to read again.
  useEffect(() => {
    if (!on || !register || !connection) {
      setResult({ status: 'off' });
      return;
    }
    let live = true;
    setResult({ status: 'loading' });
    registerClient(register, connection)
      .get('/client/cover', { query: { date } })
      .then((answer) => {
        if (!live) return;
        if (!answer.ok) {
          setResult({ status: 'error', message: answer.error.message });
          return;
        }
        const board = CoverDashboardSchema.safeParse(answer.data);
        setResult(
          board.success
            ? {
                status: 'ready',
                cover: coverOfRegister(board.data),
                sheetSignatures: board.data.sheetSignatures,
              }
            : {
                status: 'error',
                message:
                  'Il registro ha risposto in un modo che lo strumento non legge: aggiorna la pagina.',
              },
        );
      })
      .catch(() => {
        if (live)
          setResult({
            status: 'error',
            message: 'Il registro non risponde. Controlla la rete e riprova.',
          });
      });
    return () => {
      live = false;
    };
  }, [on, connection, date, reloadKey]);
  return result;
}
