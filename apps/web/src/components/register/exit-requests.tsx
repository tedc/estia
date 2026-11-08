'use client';

import { DoorOpenIcon } from '@phosphor-icons/react';
import { EarlyExitRequestSchema } from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import type { DayData } from '@/components/register/day-data';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { REQUEST_STATE_LABELS, requestWhereText } from '@/lib/format';

/**
 * The early exits the families asked for this class on this day (HYB-5), in the register or on
 * the libretto: the teacher records the exit from the request (accepting it, if it still waits)
 * or refuses it with a reason. Who decides is the school's choice: the API says no otherwise.
 * Shown only when there is a request.
 */
export function ExitRequests({
  classId,
  date,
  data,
  onChanged,
}: {
  classId: string;
  date: string;
  data: DayData;
  onChanged: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [refusing, setRefusing] = useState<string | null>(null);
  const requests = useLoad(
    () =>
      call(`/classes/${classId}/early-exit-requests?date=${date}`, {
        schema: z.array(EarlyExitRequestSchema),
      }),
    [call, classId, date],
  );
  const name = (id: string) => {
    const e = data.enrollments.find((x) => x.studentId === id);
    return e ? `${e.student.familyName} ${e.student.givenName}` : 'Studente';
  };
  if (requests.error) return <ErrorNote error={requests.error} retry={requests.reload} />;
  const open = (requests.data ?? []).filter((r) => r.state === 'pending' || r.state === 'granted');
  if (open.length === 0) return null;

  async function done(action: () => Promise<unknown>, message: string) {
    if (await toast.run(action, message)) {
      setRefusing(null);
      void requests.reload();
      onChanged();
    }
  }

  return (
    <Block title="Uscite chieste dalla famiglia" hint="Dal registro o dal libretto">
      <ul className="plain todo-list" style={{ marginTop: 12 }}>
        {open.map((r) => {
          const state = REQUEST_STATE_LABELS[r.state] ?? { label: r.state, tone: 'ink' };
          return (
            <li key={r.id} className="todo">
              <div className="what">
                {name(r.studentId)} alle {r.clockTime}{' '}
                <span className={`tag ${state.tone}`}>{state.label}</span>
                <small>
                  {requestWhereText(r)}
                  {r.note ? `. ${r.note}` : ''}
                  {r.attendanceEventId ? '. Uscita registrata' : ''}
                </small>
              </div>
              {r.attendanceEventId ? null : (
                <span>
                  <button
                    type="button"
                    className="btn small accent"
                    onClick={() =>
                      void done(
                        () =>
                          call('/attendance-events', {
                            method: 'POST',
                            body: {
                              studentId: r.studentId,
                              date,
                              kind: 'early_exit',
                              clockTime: r.clockTime,
                              earlyExitRequestId: r.id,
                              strict: true,
                            },
                          }),
                        'Uscita registrata',
                      )
                    }
                  >
                    <DoorOpenIcon aria-hidden /> Registra l’uscita
                  </button>{' '}
                  {r.state === 'pending' ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() => setRefusing(r.id)}
                    >
                      Rifiuta
                    </button>
                  ) : null}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {refusing ? (
        <CancelDialog
          title="Rifiuta l’uscita"
          confirm="Rifiuta"
          label="Motivo, che la famiglia legge"
          onClose={() => setRefusing(null)}
          onConfirm={(reason) =>
            done(
              () =>
                call(`/early-exit-requests/${refusing}/refuse`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Uscita rifiutata',
            )
          }
        />
      ) : null}
    </Block>
  );
}
