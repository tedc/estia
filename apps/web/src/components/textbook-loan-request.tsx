'use client';

import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';

/** Euro written by a person («12.500,50») in cents; `null` if empty or not a number. */
function cents(value: string): number | null {
  const v = value.trim();
  if (v === '') return null;
  const n = Number(v.replace(/\./g, '').replace(',', '.'));
  return Number.isNaN(n) ? null : Math.round(n * 100);
}

/**
 * The request for the books on loan: by the family or the student from their area (one student),
 * or by the office for a request on paper (a list of students). ISEE and children are what the
 * school's criteria may rank on: both optional, the school decides what counts.
 */
export function RequestForm({
  schoolYearId,
  studentId,
  students,
  onDone,
}: {
  /** Left out by the family: the API takes the latest school year. */
  schoolYearId?: string;
  studentId?: string;
  students?: readonly (readonly [string, string])[];
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const s = (k: string) => String(f.get(k) ?? '').trim();
        const isee = cents(s('isee'));
        if (s('isee') !== '' && isee === null) {
          toast.error(new Error('Scrivi l’ISEE in euro, per esempio 12.500,00.'));
          return;
        }
        const children = s('dependentChildren');
        if (
          await toast.run(
            () =>
              call('/textbook-loan-requests', {
                method: 'POST',
                body: {
                  studentId: studentId ?? s('studentId'),
                  ...(schoolYearId ? { schoolYearId } : {}),
                  ...(isee !== null ? { iseeCents: isee } : {}),
                  ...(children ? { dependentChildren: Number(children) } : {}),
                  ...(s('notes') ? { notes: s('notes') } : {}),
                },
              }),
            'Domanda presentata',
          )
        )
          onDone();
      }}
    >
      {students ? (
        <SelectField label="Studente" name="studentId" required options={students} />
      ) : null}
      <div className="form-row">
        <label className="field">
          ISEE in euro (facoltativo)
          <input name="isee" inputMode="decimal" />
        </label>
        <label className="field">
          Figli a carico (facoltativo)
          <input name="dependentChildren" type="number" min={0} max={30} step={1} />
        </label>
      </div>
      <label className="field">
        Note
        <input name="notes" maxLength={1000} />
      </label>
      <p className="label">
        La scuola mette in graduatoria le domande con i criteri deliberati dai suoi organi; l’ISEE
        lo vedono solo la segreteria e chi presenta la domanda.
      </p>
      <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
        Presenta la domanda
      </button>
    </form>
  );
}
