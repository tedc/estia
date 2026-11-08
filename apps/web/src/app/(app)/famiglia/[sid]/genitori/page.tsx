'use client';

import { UsersThreeIcon } from '@phosphor-icons/react';
import { GuardianConsentStateSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatInstant } from '@/lib/format';

const SCHOOL_DEFAULT_LABELS: Record<string, string> = {
  full: 'vedono tutto il registro e ricevono le comunicazioni',
  communications_only: 'ricevono solo le comunicazioni',
  none: 'non vedono niente',
};

/**
 * The student of age chooses, area by area, what their parents still see (FAM-1). Each choice is
 * kept: a new one replaces the old one, which stays in the list.
 */
export default function GuardianConsentPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/guardian-consent`, { schema: GuardianConsentStateSchema }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const head = (
    <>
      <h1 className="title">Cosa vedono i tuoi genitori</h1>
      <p className="subtitle">
        Senza una tua scelta vale la regola della scuola: i genitori di uno studente maggiorenne{' '}
        {SCHOOL_DEFAULT_LABELS[data.schoolDefault] ?? 'seguono la regola della scuola'}.
      </p>
    </>
  );
  if (!data.isAdult)
    return (
      <>
        {head}
        <Empty title="Potrai scegliere da maggiorenne.">
          Dal {formatDate(data.adulthoodDate)} decidi tu che cosa vedono i tuoi genitori.
        </Empty>
      </>
    );
  if (!data.studentsChoose)
    return (
      <>
        {head}
        <Empty title="La scuola non fa scegliere.">
          Per cambiare che cosa vedono i tuoi genitori chiedi alla segreteria.
        </Empty>
      </>
    );
  const current = data.studentConsent;
  return (
    <>
      {head}
      <form
        className="form card"
        style={{ padding: 16, marginTop: 12 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            await toast.run(
              () =>
                call(`/students/${sid}/guardian-consent`, {
                  method: 'POST',
                  body: {
                    record: f.get('record') === 'on',
                    communications: f.get('communications') === 'on',
                  },
                }),
              'Scelta registrata',
            )
          )
            void reload();
        }}
      >
        <fieldset className="field">
          <legend>
            <UsersThreeIcon aria-hidden="true" /> I miei genitori possono
          </legend>
          <Checkbox
            key={`record-${current?.id ?? 'none'}`}
            name="record"
            defaultChecked={current ? current.record : data.schoolDefault === 'full'}
          >
            Vedere voti, assenze, note e documenti, e prenotare i colloqui
          </Checkbox>
          <Checkbox
            key={`communications-${current?.id ?? 'none'}`}
            name="communications"
            defaultChecked={current ? current.communications : data.schoolDefault !== 'none'}
          >
            Ricevere le comunicazioni della scuola
          </Checkbox>
        </fieldset>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Salva la scelta
        </button>
        <p className="label">
          Puoi cambiare idea quando vuoi: la scuola tiene traccia di ogni scelta.
        </p>
      </form>
      {data.history.length > 0 ? (
        <>
          <h2 className="label" style={{ fontWeight: 600, marginTop: 20 }}>
            Le tue scelte
          </h2>
          <ul className="plain todo-list" style={{ marginTop: 8 }}>
            {data.history.map((c, i) => (
              <li key={c.id} className="todo">
                <div className="what">
                  {c.record ? 'Registro: sì' : 'Registro: no'}.{' '}
                  {c.communications ? 'Comunicazioni: sì' : 'Comunicazioni: no'}.
                  <small>{formatInstant(c.decidedAt)}</small>
                </div>
                {i === 0 ? <span className="tag green">In vigore</span> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  );
}
