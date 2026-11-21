'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import { JustificationMotivesOfferedSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { describeEvent, JustifiedNote, JustifyForm, useFamilyData } from '@/components/family';
import { JustificationFormSheet, justificationOrigin } from '@/components/justifications';
import { printSheet } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { Block, ErrorNote, Loading, Meter } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatMinutes, validityStatusText } from '@/lib/format';

/**
 * Absences, late entries and exits; those to justify first, with the form one tap away. Where the
 * school takes only the booklet (HYB-4), no button: the family signs the booklet or prints the form.
 */
export default function FamilyAbsencesPage() {
  const { sid } = useParams<{ sid: string }>();
  const { myStudents, call, school } = useSession();
  const me = myStudents.find((s) => s.id === sid);
  const isSelf = me?.relation === 'self';
  // The API says who may justify: a student of age, a guardian the school allows, in the register.
  const mayJustify = me?.mayJustify ?? true;
  const bookletOnly = me?.justificationChannel === 'paper';
  const paperTaken = me?.justificationChannel !== 'register';
  const [open, setOpen] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const { data, error, reload } = useFamilyData(sid, 1);
  // The API says which dedicated motives to offer (PLAN-8: sporting ones, as the school chose).
  const { data: offered } = useLoad(
    () =>
      call(`/students/${sid}/justification-motives`, {
        schema: JustificationMotivesOfferedSchema,
      }).catch(() => ({ motives: [] })),
    [call, sid],
  );
  const motives = offered?.motives ?? [];
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const v = data.overview.validity;
  const live = data.overview.attendance.filter((a) => !a.cancellation);
  const pending = live.filter((a) => a.requiresJustification && !a.justified);
  const rest = live.filter((a) => !(a.requiresJustification && !a.justified)).reverse();
  return (
    <>
      <h1 className="title">Assenze</h1>
      {v.allowedAbsentMinutes ? (
        <div style={{ marginTop: 12 }}>
          <p>
            <strong className="num">{formatMinutes(v.countedAbsentMinutes)}</strong> su{' '}
            {formatMinutes(v.allowedAbsentMinutes)} consentite per la validità dell’anno.
            {validityStatusText(v) ? <strong> {validityStatusText(v)}.</strong> : null}
          </p>
          <Meter
            ratio={v.countedAbsentMinutes / v.allowedAbsentMinutes}
            tone={v.status === 'over_limit' ? 'red' : v.status === 'at_risk' ? 'amber' : undefined}
          />
        </div>
      ) : null}
      <Block
        title="Da giustificare"
        hint={pending.length ? `${pending.length}` : undefined}
        action={
          paperTaken && pending.length > 0 ? (
            <button type="button" className="btn small line" onClick={printSheet}>
              <PrinterIcon size={16} weight="bold" aria-hidden="true" />
              Stampa il modulo
            </button>
          ) : null
        }
      >
        {bookletOnly && pending.length > 0 ? (
          <p className="callout" style={{ marginTop: 10 }}>
            La scuola raccoglie le giustificazioni sul libretto: firmalo e consegnalo a scuola. Se
            non hai il libretto, stampa il modulo con le assenze già scritte.
          </p>
        ) : null}
        {sent ? <JustifiedNote key={sent} text={sent} /> : null}
        {pending.length === 0 ? (
          <p className="empty">Niente da giustificare.</p>
        ) : (
          pending.map((a) => (
            <div key={a.id} className="card alert" style={{ marginTop: 10 }}>
              <strong>{describeEvent(a)}</strong>
              {open === a.id ? (
                <JustifyForm
                  event={a}
                  motives={motives}
                  onDone={() => {
                    setOpen(null);
                    setSent(describeEvent(a).toLowerCase());
                    void reload();
                  }}
                />
              ) : mayJustify ? (
                <div>
                  <button
                    type="button"
                    className="btn small"
                    style={{ marginTop: 8 }}
                    onClick={() => setOpen(a.id)}
                  >
                    Giustifica
                  </button>
                </div>
              ) : bookletOnly ? null : (
                <p className="label" style={{ color: 'inherit', marginTop: 6 }}>
                  {isSelf
                    ? 'Fino ai 18 anni giustifica un genitore; da maggiorenne lo fai tu da qui.'
                    : 'Per questo studente la giustificazione non spetta a te.'}
                </p>
              )}
            </div>
          ))
        )}
      </Block>
      <Block title="Storico">
        {rest.length === 0 ? (
          <p className="empty">Nessuna assenza.</p>
        ) : (
          <ul className="plain todo-list">
            {rest.map((a) => (
              <li key={a.id} className="todo">
                <div className="what">{describeEvent(a)}</div>
                {a.requiresJustification ? (
                  <span className="tag green">
                    Giustificata
                    {a.justification?.channel === 'paper' ? ` · ${justificationOrigin(a)}` : ''}
                  </span>
                ) : (
                  <span className="tag">Con permesso</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Block>
      {paperTaken && data.overview.student ? (
        <JustificationFormSheet
          school={school.schoolName}
          student={`${data.overview.student.givenName} ${data.overview.student.familyName}`}
          className={me?.className}
          events={pending}
        />
      ) : null}
    </>
  );
}
