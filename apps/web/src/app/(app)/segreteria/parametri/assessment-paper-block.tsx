'use client';

import { AssessmentPaperSettingsSchema } from '@registro/contracts';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ASSESSMENT_PAPER_RELEASE_LABELS } from '@/lib/format';

/**
 * The paper of a test attached in the agenda (PRV-1): from when its teacher may show it to the
 * class, and whether the colleagues of the class read it before (the support teacher who
 * prepares the simplified copy, for instance). Students and families never see it before.
 */
export function AssessmentPaperBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/assessment-paper-settings', { schema: AssessmentPaperSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const body = {
      release: String(f.get('release')),
      classTeachersRead: f.get('classTeachersRead') === 'on',
    };
    const ok = await toast.run(
      () => call('/school/assessment-paper-settings', { method: 'POST', body }),
      'Regole delle prove salvate',
    );
    if (ok) void reload();
  }

  return (
    <Block
      title="Prove delle verifiche"
      hint="Il file del compositore che il docente allega alla verifica in agenda"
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
            label="Il docente può mostrare la prova alla classe"
            name="release"
            defaultValue={data.release}
            disabled={!can.presidenza}
            options={Object.entries(ASSESSMENT_PAPER_RELEASE_LABELS).map(
              ([value, label]) => [value, label] as const,
            )}
          />
          <Checkbox
            name="classTeachersRead"
            defaultChecked={data.classTeachersRead}
            disabled={!can.presidenza}
          >
            Prima della verifica la vedono anche gli altri docenti della classe
          </Checkbox>
          <p className="label">
            Prima che il docente la mostri, la prova la vedono solo lui e la presidenza: mai
            studenti e famiglie.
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
