'use client';

import { MegaphoneIcon } from '@phosphor-icons/react';
import {
  CAMPUS_PUBLISH_RULES,
  CLASS_PUBLISH_RULES,
  type CommunicationSettings,
  CommunicationSettingsSchema,
  PEOPLE_PUBLISH_RULES,
  SCHOOL_PUBLISH_RULES,
} from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { PUBLISH_RULE_LABELS } from '@/lib/format';

const SCOPES = [
  ['school', 'A tutta la scuola', SCHOOL_PUBLISH_RULES],
  ['campus', 'A un plesso', CAMPUS_PUBLISH_RULES],
  ['class', 'A una classe', CLASS_PUBLISH_RULES],
  ['people', 'A persone scelte', PEOPLE_PUBLISH_RULES],
] as const;

/**
 * Who may publish communications to the school, a plesso, a class or named people. The register
 * only suggests the rule it had before; the presidenza decides, every change is audited.
 */
export function CommunicationSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/communication-settings', { schema: CommunicationSettingsSchema }),
    [call],
  );

  async function save(body: CommunicationSettings) {
    const ok = await toast.run(
      () => call('/school/communication-settings', { method: 'POST', body }),
      'Regole delle comunicazioni salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Chi pubblica le comunicazioni"
      hint="Presidenza e segreteria possono sempre; le famiglie mai"
    >
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const body = CommunicationSettingsSchema.safeParse(
              Object.fromEntries(SCOPES.map(([scope]) => [scope, String(f.get(scope) ?? '')])),
            );
            if (body.success) void save(body.data);
          }}
        >
          {SCOPES.map(([scope, label, rules]) => (
            <SelectField
              key={`${scope}-${data[scope]}`}
              label={label}
              name={scope}
              disabled={!can.presidenza}
              defaultValue={data[scope]}
              options={rules.map((r) => [r, PUBLISH_RULE_LABELS[r] ?? r] as const)}
            />
          ))}
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!can.presidenza}
          >
            <MegaphoneIcon aria-hidden="true" /> Salva chi pubblica
          </button>
        </form>
      )}
    </Block>
  );
}
