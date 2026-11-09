'use client';

import { RiskSettingsSchema } from '@registro/contracts';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { DROPOUT_AUDIENCE_LABELS } from '@/lib/format';

const percent = (share: number) => Math.round(share * 100);

/**
 * When the register warns about absences and dropping out: the share of the allowed absences
 * from which a student is «vicino al limite» (teacher, family, statistics) and the signals of
 * the dropout risk, and who reads them (STAT-1, after the school's impact assessment). The three
 * quarters of attendance are of the law and are not here.
 */
export function RiskSettingsBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/risk-settings', { schema: RiskSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const share = (name: string) => Number(f.get(name)) / 100;
    const body = {
      attendanceWarningShare: share('attendanceWarningShare'),
      absenceShare: share('absenceShare'),
      gradeDrop: Number(f.get('gradeDrop')),
      disciplinaryNotes: Number(f.get('disciplinaryNotes')),
      insufficientSubjects: Number(f.get('insufficientSubjects')),
      dropoutAudience: String(f.get('dropoutAudience')),
    };
    const ok = await toast.run(
      () => call('/school/risk-settings', { method: 'POST', body }),
      'Soglie di assenze e rischio salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Assenze e rischio di abbandono"
      hint="Per la validità dell’anno serve frequentare 3/4 dell’orario (DPR 122/2009): lo dice la legge"
    >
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
          <label className="field">
            «Vicino al limite» da questa quota delle assenze consentite (%)
            <input
              type="number"
              name="attendanceWarningShare"
              min={1}
              max={100}
              step={1}
              required
              defaultValue={percent(data.attendanceWarningShare ?? 0.8)}
              aria-describedby="attendance-warning-hint"
            />
          </label>
          <p id="attendance-warning-hint" className="label">
            Con 80 lo studente è segnalato al docente, alla famiglia e nelle statistiche quando ha
            fatto l’80% delle assenze che può fare nell’anno.
          </p>
          <div className="form-row">
            <label className="field">
              Segnale di rischio: monte ore perso (%)
              <input
                type="number"
                name="absenceShare"
                min={1}
                max={100}
                step={1}
                required
                defaultValue={percent(data.absenceShare)}
              />
            </label>
            <label className="field">
              Calo della media (punti)
              <input
                type="number"
                name="gradeDrop"
                min={0.1}
                max={9}
                step={0.1}
                required
                defaultValue={data.gradeDrop}
              />
            </label>
          </div>
          <div className="form-row">
            <label className="field">
              Note disciplinari
              <input
                type="number"
                name="disciplinaryNotes"
                min={1}
                max={50}
                step={1}
                required
                defaultValue={data.disciplinaryNotes}
              />
            </label>
            <label className="field">
              Materie insufficienti
              <input
                type="number"
                name="insufficientSubjects"
                min={1}
                max={14}
                step={1}
                required
                defaultValue={data.insufficientSubjects}
              />
            </label>
          </div>
          <SelectField
            label="Chi vede i segnali di rischio di abbandono"
            name="dropoutAudience"
            defaultValue={data.dropoutAudience ?? 'class_teachers'}
            disabled={!can.presidenza}
            hint="Lo decide la scuola con la sua valutazione d’impatto (GDPR, art. 35). Sono segnali per il consiglio di classe, non un giudizio: non usano mai dati sanitari, religione, PEI o PDP."
            options={Object.entries(DROPOUT_AUDIENCE_LABELS).map(
              ([value, label]) => [value, label] as const,
            )}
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
