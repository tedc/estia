'use client';

import { PenNibIcon } from '@phosphor-icons/react';
import { PlanSignNoticeSettingsSchema, STUDENT_PLAN_KINDS } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { PLAN_LABELS } from '@/lib/format';

type Kind = (typeof STUDENT_PLAN_KINDS)[number];

/**
 * Who is told of a plan to sign (PLAN-4): for each kind of plan, whether its approved version
 * is notified to the family that signs it (and to the student for their own PFI). A school that
 * signs on paper at the meeting leaves the kind out. The notice carries no content.
 */
export function PlanSignNoticeBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/plan-sign-notice-settings', { schema: PlanSignNoticeSettingsSchema }),
    [call],
  );
  const [kinds, setKinds] = useState<Kind[]>([]);
  useEffect(() => {
    if (data) setKinds([...data.kinds]);
  }, [data]);

  async function save() {
    const body = { kinds: STUDENT_PLAN_KINDS.filter((k) => kinds.includes(k)) };
    const ok = await toast.run(
      () => call('/school/plan-sign-notice-settings', { method: 'POST', body }),
      'Avvisi dei documenti da firmare salvati',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Avviso dei documenti da firmare"
      hint="Alla famiglia arriva solo «Un documento da firmare»: mai il tipo né il contenuto"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <fieldset className="field" disabled={!can.presidenza}>
            <legend className="label">
              <PenNibIcon aria-hidden="true" /> Avvisa chi firma quando è approvata una versione di
            </legend>
            {STUDENT_PLAN_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                checked={kinds.includes(kind)}
                onChange={(on) => setKinds(on ? [...kinds, kind] : kinds.filter((k) => k !== kind))}
                disabled={!can.presidenza}
              >
                {PLAN_LABELS[kind] ?? kind}
              </Checkbox>
            ))}
            <p className="label">
              Firmano i genitori che possono agire (mai chi è escluso dal tribunale) e lo studente
              per il suo PFI. Togli un tipo se lo firmate su carta alla riunione: si firma lo
              stesso, senza avviso. Ognuno può spegnere l’avviso in Notifiche.
            </p>
          </fieldset>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!can.presidenza}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
