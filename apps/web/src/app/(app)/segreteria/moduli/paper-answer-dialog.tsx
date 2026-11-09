'use client';

import { ConsentPaperSignersSchema } from '@registro/contracts';
import { useState } from 'react';
import { DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog, ErrorNote, Loading, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { todayIso } from '@/lib/format';

type Answer = 'accepted' | 'refused';

/**
 * The office records the slip a family signed and handed back (HYB-2): what was ticked, the date
 * written on the sheet and who signed it (one guardian, both when the form needs them, or the
 * student of age). The API checks who may sign and the dates; its message says what to fix.
 */
export function PaperAnswerDialog({
  requestId,
  studentName,
  onClose,
  onDone,
}: {
  requestId: string;
  studentName: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [answer, setAnswer] = useState<Answer>('accepted');
  // Who may sign follows the date written on the sheet (age and guardianships on that day).
  const [signedOn, setSignedOn] = useState(todayIso());
  const { data, error, reload } = useLoad(
    () =>
      call(`/consent-requests/${requestId}/paper-signers?on=${signedOn}`, {
        schema: ConsentPaperSignersSchema,
      }),
    [call, requestId, signedOn],
  );
  const two = (data?.signaturesToAccept ?? 1) > 1 && answer === 'accepted';
  const guardians = (data?.guardians ?? []).map((g) => [g.id, g.displayName] as const);

  return (
    <Dialog title={`Tagliando di ${studentName}`} onClose={onClose}>
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading rows={3} />
      ) : (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const guardianIds = data.studentIsAdult
              ? []
              : [...new Set(['first', 'second'].map((k) => String(f.get(k) ?? '')))].filter(
                  Boolean,
                );
            const ok = await toast.run(
              () =>
                call(`/consent-requests/${requestId}/paper-answer`, {
                  method: 'POST',
                  body: {
                    answer,
                    signedOn: String(f.get('signedOn')),
                    signer: data.studentIsAdult ? 'self' : 'guardian',
                    guardianIds,
                  },
                }),
              'Tagliando registrato: conta come la risposta nel registro',
            );
            if (ok) onDone();
          }}
        >
          <Segmented
            label="Sul tagliando"
            value={answer}
            onChange={setAnswer}
            options={[
              ['accepted', 'Accetto'],
              ['refused', 'Non accetto'],
            ]}
          />
          <DateField
            label="Data scritta sul foglio"
            name="signedOn"
            required
            value={signedOn}
            onChange={(iso) => {
              if (iso) setSignedOn(iso);
            }}
            max={todayIso()}
          />
          {data.studentIsAdult ? (
            <p className="label">Lo studente è maggiorenne: firma lui il tagliando.</p>
          ) : guardians.length === 0 ? (
            <p className="callout amber">
              Nessun genitore o tutore può agire per lo studente: controlla i dati della famiglia in
              anagrafica.
            </p>
          ) : (
            <div className="form-row" key={guardians.map(([id]) => id).join()}>
              <SelectField
                label="Ha firmato"
                name="first"
                required
                options={guardians}
                defaultValue={guardians[0]?.[0]}
              />
              {two || guardians.length > 1 ? (
                <SelectField
                  label={two ? 'Seconda firma' : 'Seconda firma (facoltativa)'}
                  name="second"
                  required={two}
                  options={two ? guardians : [['', 'Nessuna'] as const, ...guardians]}
                  defaultValue={two ? guardians[1]?.[0] : ''}
                />
              ) : null}
            </div>
          )}
          {two ? (
            <p className="label">Il modulo chiede la firma di entrambi i genitori per accettare.</p>
          ) : null}
          <button
            type="submit"
            className="btn accent"
            style={{ width: 'fit-content' }}
            disabled={!data.studentIsAdult && guardians.length === 0}
          >
            Registra il tagliando
          </button>
        </form>
      )}
    </Dialog>
  );
}
