'use client';

import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  NotificationPreferenceSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_KIND_LABELS,
  NOTIFICATION_MODE_LABELS,
} from '@/lib/format';
import { PushDeviceBlock } from './push-device-block';
import { SessionsBlock } from './sessions-block';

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
            {/* The invitation always goes out: it is how a new person gets in, not a preference. */}
            {NOTIFICATION_KINDS.filter((k) => k !== 'invitation' && k !== 'account_notice').map(
              (k) => (
                <tr key={k}>
                  <th scope="row">{NOTIFICATION_KIND_LABELS[k]}</th>
                  {NOTIFICATION_CHANNELS.map((c) => (
                    <td key={c}>
                      <SelectField
                        className="compact"
                        hideLabel
                        label={`${NOTIFICATION_KIND_LABELS[k]}, ${NOTIFICATION_CHANNEL_LABELS[c]}`}
                        value={mode(k, c)}
                        onChange={async (v) => {
                          if (
                            await toast.run(
                              () =>
                                call('/me/notification-preferences', {
                                  method: 'POST',
                                  body: { kind: k, channel: c, mode: v },
                                }),
                              'Preferenza salvata',
                            )
                          )
                            void reload();
                        }}
                        options={Object.entries(NOTIFICATION_MODE_LABELS).map(
                          ([m, label]) => [m, label] as const,
                        )}
                      />
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </Scroll>
      <p className="label" style={{ marginTop: 12, maxWidth: 680 }}>
        Le notifiche push arrivano sui dispositivi dove le hai attivate qui sotto; senza un
        dispositivo attivo restano solo le email.
      </p>
      <div style={{ marginTop: 20, maxWidth: 720 }}>
        <PushDeviceBlock />
      </div>
      <div style={{ marginTop: 20, maxWidth: 720 }}>
        <SessionsBlock />
      </div>
    </>
  );
}
