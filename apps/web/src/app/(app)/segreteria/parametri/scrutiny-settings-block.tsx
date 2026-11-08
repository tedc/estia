'use client';

import { ScrutinySettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';

const RECOMPUTE_OPTIONS = [
  ['keep', 'Restano come le ha scritte il docente'],
  ['replace', 'Sono sostituite dalla proposta calcolata'],
] as const;

/**
 * The criteria of the collegio docenti for the scrutini: from which decimals a proposal rounds
 * the average up, how many insufficient subjects still allow a suspended judgement, and what a
 * recalculation does to the proposals a teacher already wrote (SCR-1).
 */
export function ScrutinySettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/scrutiny-settings', { schema: ScrutinySettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      gradeProposalThreshold: Number(f.get('gradeProposalThreshold')) / 100,
      maxDebtSubjects: Number(f.get('maxDebtSubjects')),
      recomputeKeepsEdited: f.get('recompute') !== 'replace',
    };
    const ok = await toast.run(
      () => call('/school/scrutiny-settings', { method: 'POST', body }),
      'Criteri degli scrutini salvati',
    );
    if (ok) void reload();
  }

  return (
    <Block title="Scrutini" hint="Criteri deliberati dal collegio docenti">
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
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
          <div className="form-row">
            <label className="field">
              La proposta arrotonda in su da questi centesimi
              <input
                type="number"
                name="gradeProposalThreshold"
                min={5}
                max={100}
                step={5}
                required
                defaultValue={Math.round(data.gradeProposalThreshold * 100)}
                aria-describedby="proposal-threshold-hint"
              />
            </label>
            <label className="field">
              Materie insufficienti per sospendere il giudizio, al massimo
              <input
                type="number"
                name="maxDebtSubjects"
                min={0}
                max={14}
                step={1}
                required
                defaultValue={data.maxDebtSubjects}
              />
            </label>
          </div>
          <p id="proposal-threshold-hint" className="label">
            Con 50 una media di 6,50 propone 7 e una di 6,49 propone 6; con 100 si arrotonda sempre
            in giù.
          </p>
          <SelectField
            label="Quando chi presiede ricalcola le proposte, quelle scritte dal docente"
            name="recompute"
            options={RECOMPUTE_OPTIONS}
            defaultValue={data.recomputeKeepsEdited === false ? 'replace' : 'keep'}
            hint="Le medie seguono sempre i voti messi o annullati dopo l’apertura dello scrutinio."
          />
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
