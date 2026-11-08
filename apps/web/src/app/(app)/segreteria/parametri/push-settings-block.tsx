'use client';

import { PushSettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { PUSH_DETAIL_LABELS } from '@/lib/format';

/**
 * What a push notification says on the lock screen (NOT-3): the kind of news, as the email
 * subject, or only that there is news. Never the act: the rest is behind the login.
 */
export function PushSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/push-settings', { schema: PushSettingsSchema }),
    [call],
  );

  async function save(detail: string) {
    const ok = await toast.run(
      () => call('/school/push-settings', { method: 'POST', body: { detail } }),
      'Testo delle notifiche push salvato',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Testo delle notifiche push"
      hint="Che cosa si legge sul telefono bloccato quando arriva una notifica del registro"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={1} />
      ) : (
        <div className="form" style={{ marginTop: 12, maxWidth: 520 }}>
          <SelectField
            label="La notifica dice"
            value={data.detail}
            disabled={!can.presidenza}
            onChange={(v) => void save(v)}
            options={Object.entries(PUSH_DETAIL_LABELS).map(([v, label]) => [v, label] as const)}
            hint="Con «solo che c’è una novità» chi guarda il telefono non capisce se è un voto, un’assenza o una nota. Mai il voto, il nome o il testo."
          />
        </div>
      )}
    </Block>
  );
}
