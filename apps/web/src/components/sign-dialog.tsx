'use client';

import { CreatedResponseSchema } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { addDays, ordinal } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Dialog } from './ui';

export interface HourToSign {
  classGroupId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  date: string;
  slot: number;
  /** In supplenza: shown so the teacher knows whose hour it is. */
  substituteFor?: string;
}

/**
 * Signs an hour with its topic, optional homework with a due date and the Educazione civica or
 * orientation tag. The API records the signature with the teacher's role (or as substitute).
 */
export function SignDialog({
  hour,
  onClose,
  onSigned,
}: {
  hour: HourToSign;
  onClose: () => void;
  onSigned: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const homework = String(form.get('homework') ?? '').trim();
    const dueOn = String(form.get('dueOn') ?? '');
    const tags = ['civic_education', 'orientation'].filter((t) => form.get(t) === 'on');
    setBusy(true);
    const ok = await toast.run(
      () =>
        call('/lessons', {
          method: 'POST',
          schema: CreatedResponseSchema,
          body: {
            classGroupId: hour.classGroupId,
            subjectId: hour.subjectId,
            date: hour.date,
            slot: hour.slot,
            topic: String(form.get('topic') ?? '').trim(),
            assignments: homework && dueOn ? [{ text: homework, dueOn }] : [],
            tags,
          },
        }),
      `${ordinal(hour.slot)} ora in ${hour.className} firmata`,
    );
    setBusy(false);
    if (ok) {
      onSigned();
      onClose();
    }
  }

  return (
    <Dialog title={`Firma la ${ordinal(hour.slot)} ora in ${hour.className}`} onClose={onClose}>
      <p className="label" style={{ marginTop: -8, marginBottom: 12 }}>
        {hour.subjectName}
        {hour.substituteFor ? `, in supplenza per ${hour.substituteFor}` : ''}
      </p>
      <form className="form" onSubmit={submit}>
        <label className="field">
          Argomento
          <input name="topic" required maxLength={2000} placeholder="Che cosa si è fatto" />
        </label>
        <div className="form-row">
          <label className="field" style={{ flex: '3 1 240px' }}>
            Compiti (facoltativo)
            <input name="homework" maxLength={2000} placeholder="pp. 132–135" />
          </label>
          <label className="field">
            Per il
            <input name="dueOn" type="date" defaultValue={addDays(hour.date, 2)} min={hour.date} />
          </label>
        </div>
        <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label" style={{ marginBottom: 6 }}>
            L’ora conta anche per
          </legend>
          <label className="check">
            <input type="checkbox" name="civic_education" /> Educazione civica
          </label>
          <label className="check">
            <input type="checkbox" name="orientation" /> Orientamento
          </label>
        </fieldset>
        <div className="actions">
          <button type="submit" className="btn accent" disabled={busy}>
            Firma
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
        </div>
      </form>
    </Dialog>
  );
}
