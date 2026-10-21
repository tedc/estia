'use client';

import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  NotificationPreferenceSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_KIND_LABELS,
  NOTIFICATION_MODE_LABELS,
} from '@/lib/format';

/**
 * What the register tells me and how: for each kind of event, by email and by push, at once, in
 * the daily summary, or not at all.
 */
export default function NotificationsPage() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/me/notification-preferences', { schema: z.array(NotificationPreferenceSchema) }),
    [call],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mode = (kind: string, channel: string) =>
    data.find((p) => p.kind === kind && p.channel === channel)?.mode ?? 'off';

  return (
    <>
      <PageHead
        title="Notifiche"
        subtitle="Che cosa ti avvisa il registro e come: subito, nel riepilogo del giorno o mai"
      />
      <Scroll style={{ marginTop: 20, maxWidth: 720 }}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Quando</th>
              {NOTIFICATION_CHANNELS.map((c) => (
                <th key={c} scope="col">
                  {NOTIFICATION_CHANNEL_LABELS[c]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {NOTIFICATION_KINDS.map((k) => (
              <tr key={k}>
                <th scope="row">{NOTIFICATION_KIND_LABELS[k]}</th>
                {NOTIFICATION_CHANNELS.map((c) => (
                  <td key={c}>
                    <select
                      className="input small"
                      style={{ width: 'auto' }}
                      aria-label={`${NOTIFICATION_KIND_LABELS[k]}, ${NOTIFICATION_CHANNEL_LABELS[c]}`}
                      value={mode(k, c)}
                      onChange={async (e) => {
                        if (
                          await toast.run(
                            () =>
                              call('/me/notification-preferences', {
                                method: 'POST',
                                body: { kind: k, channel: c, mode: e.target.value },
                              }),
                            'Preferenza salvata',
                          )
                        )
                          void reload();
                      }}
                    >
                      {Object.entries(NOTIFICATION_MODE_LABELS).map(([m, label]) => (
                        <option key={m} value={m}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      <p className="label" style={{ marginTop: 12, maxWidth: 680 }}>
        L’invio di email e notifiche push è in preparazione: le preferenze valgono da subito e
        restano quando arriva.
      </p>
    </>
  );
}
