'use client';

import { SignatureIcon } from '@phosphor-icons/react';
import { ADULT_PLAN_SIGNERS, PlanSignatureSettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const SIGNER_LABELS: Record<(typeof ADULT_PLAN_SIGNERS)[number], string> = {
  student: 'Solo lo studente',
  student_and_guardians: 'Lo studente e anche i genitori',
};

/**
 * Who signs the PEI, PDP and PFI of a student of age (PLAN-5): the student always; the guardians
 * who still see the record too, if the school says so. The presidenza chooses.
 */
export function PlanSignatureSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/plan-signature-settings', { schema: PlanSignatureSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const body = { adultSigners: String(new FormData(form).get('adultSigners')) };
    const ok = await toast.run(
      () => call('/school/plan-signature-settings', { method: 'POST', body }),
      'Firma dei piani salvata',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Firma dei piani degli studenti maggiorenni"
      hint="PEI, PDP e PFI: lo studente maggiorenne firma sempre il suo piano"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <form
          key={JSON.stringify(data)}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          <SelectField
            label="Chi firma il piano di uno studente maggiorenne"
            name="adultSigners"
            required
            disabled={!can.presidenza}
            defaultValue={data.adultSigners}
            options={ADULT_PLAN_SIGNERS.map((v) => [v, SIGNER_LABELS[v]] as const)}
          />
          <p className="label">
            <SignatureIcon aria-hidden="true" /> I genitori firmano solo se vedono ancora il
            registro del figlio maggiorenne. Ogni firma resta con chi l’ha messa e quando.
          </p>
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
