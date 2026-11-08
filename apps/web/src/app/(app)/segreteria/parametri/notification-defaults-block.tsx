'use client';

import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_MODES,
  SchoolNotificationDefaultSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_KIND_LABELS,
  NOTIFICATION_MODE_LABELS,
} from '@/lib/format';

type Mode = (typeof NOTIFICATION_MODES)[number];

/**
 * How the school notifies whoever has not chosen (CONF-3): for each kind of event, by email and
 * by push, at once, in the daily summary or not at all. The register only suggests a starting
 * point; the presidenza decides; each person can still choose otherwise in «Notifiche».
 */
export function NotificationDefaultsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () =>
      call('/school/notification-defaults', { schema: z.array(SchoolNotificationDefaultSchema) }),
    [call],
  );

  async function save(kind: string, channel: string, mode: Mode) {
    const ok = await toast.run(
      () =>
        call('/school/notification-defaults', {
          method: 'POST',
          body: { defaults: [{ kind, channel, mode }] },
        }),
      'Notifiche della scuola salvate',
    );
    if (ok) void reload();
  }

  async function restore() {
    if (!data) return;
    const defaults = data
      .filter((d) => d.mode !== d.registerMode)
      .map((d) => ({ kind: d.kind, channel: d.channel, mode: d.registerMode }));
    if (defaults.length === 0) return;
    const ok = await toast.run(
      () => call('/school/notification-defaults', { method: 'POST', body: { defaults } }),
      'Ripristinati i suggerimenti del registro',
    );
    if (ok) void reload();
  }

  const kinds = data ? [...new Set(data.map((d) => d.kind))] : [];
  const row = (kind: string, channel: string) =>
    data?.find((d) => d.kind === kind && d.channel === channel);
  const changed = data?.some((d) => d.mode !== d.registerMode) ?? false;

  return (
    <Block
      title="Notifiche alle persone"
      hint="Come avvisa il registro chi non ha scelto: ognuno può poi cambiarlo per sé"
    >
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <Scroll style={{ marginTop: 12 }}>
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
                {kinds.map((k) => (
                  <tr key={k}>
                    <th scope="row">{NOTIFICATION_KIND_LABELS[k] ?? k}</th>
                    {NOTIFICATION_CHANNELS.map((c) => {
                      const d = row(k, c);
                      if (!d) return <td key={c} />;
                      return (
                        <td key={c}>
                          <SelectField
                            className="compact"
                            hideLabel
                            label={`${NOTIFICATION_KIND_LABELS[k] ?? k}, ${NOTIFICATION_CHANNEL_LABELS[c]}`}
                            hint={
                              d.mode === d.registerMode
                                ? undefined
                                : `Suggerito: ${NOTIFICATION_MODE_LABELS[d.registerMode]}`
                            }
                            value={d.mode}
                            disabled={!can.presidenza}
                            onChange={(v) => void save(k, c, v)}
                            options={NOTIFICATION_MODES.map(
                              (m) => [m, NOTIFICATION_MODE_LABELS[m] ?? m] as const,
                            )}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
          {can.presidenza ? (
            <button
              type="button"
              className="btn small ghost"
              style={{ width: 'fit-content', marginTop: 12 }}
              disabled={!changed}
              onClick={() => void restore()}
            >
              <ArrowCounterClockwiseIcon size={16} aria-hidden="true" /> Torna ai suggerimenti del
              registro
            </button>
          ) : null}
        </>
      )}
    </Block>
  );
}
