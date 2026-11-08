'use client';

import { CalendarDotsIcon } from '@phosphor-icons/react';
import { type AlboSettings, AlboSettingsSchema, PUBLIC_NOTICE_KINDS } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { NOTICE_KIND_LABELS } from '@/lib/format';

type Days = AlboSettings['daysByKind'];

/**
 * The days an act stays on the albo by kind, as the regulation of the school's albo says: used
 * when the publisher leaves the days empty. The presidenza changes them; the office reads them.
 */
export function AlboSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/albo-settings', { schema: AlboSettingsSchema }),
    [call],
  );
  const [days, setDays] = useState<Record<string, string> | null>(null);
  useEffect(
    () =>
      setDays(
        data
          ? Object.fromEntries(PUBLIC_NOTICE_KINDS.map((k) => [k, String(data.daysByKind[k])]))
          : null,
      ),
    [data],
  );
  const edit = can.presidenza;
  const changed =
    Boolean(data && days) &&
    PUBLIC_NOTICE_KINDS.some((k) => days?.[k] !== String(data?.daysByKind[k]));

  async function save() {
    if (!days) return;
    const daysByKind = Object.fromEntries(
      PUBLIC_NOTICE_KINDS.map((k) => [k, Number(days[k])]),
    ) as Days;
    const ok = await toast.run(
      () => call('/school/albo-settings', { method: 'POST', body: { daysByKind } }),
      'Giorni di pubblicazione salvati',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Giorni di pubblicazione per tipo di atto"
      hint="Dal regolamento dell’albo della scuola: valgono quando chi pubblica non indica i giorni"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            <CalendarDotsIcon size={14} aria-hidden="true" /> Salva i giorni
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!days ? (
        error ? null : (
          <Loading rows={2} />
        )
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (edit && changed) void save();
          }}
        >
          <div className="form-row">
            {PUBLIC_NOTICE_KINDS.map((k) => (
              <label key={k} className="field">
                {NOTICE_KIND_LABELS[k] ?? k} (giorni)
                <input
                  type="number"
                  name={k}
                  min={1}
                  max={366}
                  required
                  readOnly={!edit}
                  value={days[k] ?? ''}
                  onChange={(e) => setDays({ ...days, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          {edit ? null : (
            <p className="label" style={{ margin: 0 }}>
              Li cambia la presidenza, secondo il regolamento dell’albo.
            </p>
          )}
        </form>
      )}
    </Block>
  );
}
