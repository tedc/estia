'use client';

import { AgendaSchema, type AssessmentCheck, AssessmentCheckSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { AgendaWeek } from '@/components/agenda-week';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ASSESSMENT_KIND_LABELS,
  addDays,
  formatDate,
  longDate,
  mondayOf,
  shortDate,
  stepSchoolDay,
  todayIso,
} from '@/lib/format';

/** The class week with assessments and homework; planning a test checks the limits first. */
export default function ClassAgendaPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, directory, me, subjectName } = useSession();
  const toast = useToast();
  const [monday, setMonday] = useState(mondayOf(todayIso()));
  const mine = [
    ...new Set(
      (directory?.teachings ?? [])
        .filter((t) => t.classGroupId === classId && t.teacherId === me.user.id)
        .map((t) => t.subjectId),
    ),
  ];
  const [draft, setDraft] = useState({
    subjectId: mine[0] ?? '',
    date: stepSchoolDay(todayIso(), 1),
    kind: 'written',
    description: '',
  });
  const [check, setCheck] = useState<AssessmentCheck | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const { data, error, reload } = useLoad(
    () =>
      call(`/classes/${classId}/agenda?from=${monday}&to=${addDays(monday, 6)}`, {
        schema: AgendaSchema,
      }),
    [call, classId, monday],
  );

  // Ask the API about the limits as soon as the date or subject changes.
  useEffect(() => {
    if (!draft.subjectId) return;
    let active = true;
    call('/assessments/check', {
      method: 'POST',
      schema: AssessmentCheckSchema,
      body: {
        classGroupId: classId,
        subjectId: draft.subjectId,
        date: draft.date,
        kind: draft.kind,
      },
    })
      .then((c) => active && setCheck(c))
      .catch(() => active && setCheck(null));
    return () => {
      active = false;
    };
  }, [call, classId, draft.subjectId, draft.date, draft.kind]);

  async function plan(e: FormEvent) {
    e.preventDefault();
    const ok = await toast.run(
      () =>
        call('/assessments', {
          method: 'POST',
          body: { classGroupId: classId, ...draft },
        }),
      'Verifica in agenda: la vedono anche studenti e famiglie',
    );
    if (ok) {
      setMonday(mondayOf(draft.date));
      setDraft((d) => ({ ...d, description: '' }));
      void reload();
    }
  }

  const mineThisWeek = (data?.assessments ?? []).filter(
    (a) => a.teacherId === me.user.id && !a.cancellation,
  );

  return (
    <>
      <div className="cols">
        <Block
          title={`Settimana dal ${shortDate(monday).slice(4)} al ${shortDate(addDays(monday, 4)).slice(4)}`}
          className="wide"
          action={
            <div className="actions">
              <button
                type="button"
                className="btn small ghost icon"
                aria-label="Settimana precedente"
                onClick={() => setMonday(addDays(monday, -7))}
              >
                ‹
              </button>
              <button
                type="button"
                className="btn small line"
                onClick={() => setMonday(mondayOf(todayIso()))}
              >
                Questa settimana
              </button>
              <button
                type="button"
                className="btn small ghost icon"
                aria-label="Settimana successiva"
                onClick={() => setMonday(addDays(monday, 7))}
              >
                ›
              </button>
            </div>
          }
        >
          {error ? <ErrorNote error={error} retry={reload} /> : null}
          {!data ? (
            <Loading />
          ) : (
            <AgendaWeek
              monday={monday}
              sources={[{ agenda: data }]}
              subjectName={subjectName}
              highlight={
                check && !check.ok && draft.date >= monday && draft.date <= addDays(monday, 6)
                  ? draft.date
                  : null
              }
            />
          )}
          {mineThisWeek.length > 0 ? (
            <ul className="plain todo-list" style={{ marginTop: 12 }}>
              {mineThisWeek.map((a) => (
                <li key={a.id} className="todo">
                  <div className="what">
                    {ASSESSMENT_KIND_LABELS[a.kind]} di {subjectName(a.subjectId)},{' '}
                    {formatDate(a.date)}
                    <small>{a.description || 'Senza descrizione'}</small>
                  </div>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => setCancelling(a.id)}
                  >
                    Annulla
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </Block>

        <Block title="Nuova verifica">
          {mine.length === 0 ? (
            <p className="empty">
              Programmi verifiche solo nelle materie che insegni in questa classe.
            </p>
          ) : (
            <form className="form" style={{ marginTop: 12 }} onSubmit={plan}>
              <label className="field">
                Materia
                <select
                  value={draft.subjectId}
                  onChange={(e) => setDraft({ ...draft, subjectId: e.target.value })}
                >
                  {mine.map((s) => (
                    <option key={s} value={s}>
                      {subjectName(s)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="form-row">
                <label className="field">
                  Giorno
                  <input
                    type="date"
                    required
                    value={draft.date}
                    min={todayIso()}
                    onChange={(e) => e.target.value && setDraft({ ...draft, date: e.target.value })}
                  />
                </label>
                <label className="field">
                  Tipo
                  <select
                    value={draft.kind}
                    onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
                  >
                    {Object.entries(ASSESSMENT_KIND_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                Argomenti
                <textarea
                  value={draft.description}
                  maxLength={2000}
                  style={{ minHeight: 64 }}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
              </label>
              {check ? (
                check.ok ? (
                  <p className="callout plain" role="status">
                    {longDate(draft.date)}: si può. Il collegio ammette {check.limits.maxPerDay}{' '}
                    verifiche al giorno
                    {check.limits.maxPerWeek ? ` e ${check.limits.maxPerWeek} a settimana` : ''}.
                  </p>
                ) : (
                  <div className="callout red" role="alert">
                    <div>
                      {check.conflicts.map((c) =>
                        c.rule === 'per_day' ? (
                          <p key="day">
                            {capital(longDate(c.date))}, con questa, la classe avrebbe {c.count}{' '}
                            verifiche: il collegio ne ammette {c.limit} al giorno.
                          </p>
                        ) : (
                          <p key="week">
                            Nella settimana dal {formatDate(c.from)} al {formatDate(c.to)}, con
                            questa, sarebbero {c.count}: il limite è {c.limit}.
                          </p>
                        ),
                      )}
                      <p style={{ marginTop: 6 }}>Scegli un altro giorno.</p>
                    </div>
                  </div>
                )
              ) : null}
              <button type="submit" className="btn accent" disabled={Boolean(check && !check.ok)}>
                Programma la verifica
              </button>
              <p className="label">Studenti e famiglie la vedono in agenda appena la programmi.</p>
            </form>
          )}
        </Block>
      </div>
      {cancelling ? (
        <CancelDialog
          title="Annulla la verifica"
          hint="Resta nel registro come annullata; sparisce dall’agenda di studenti e famiglie."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/assessments/${cancelling}/cancel`, { method: 'POST', body: { reason } }),
                'Verifica annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
