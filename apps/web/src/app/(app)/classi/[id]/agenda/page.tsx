'use client';

import { CheckCircleIcon, PaperclipIcon, WarningCircleIcon } from '@phosphor-icons/react';
import {
  AgendaSchema,
  type AssessmentCheck,
  AssessmentCheckSchema,
  StudyGroupSchema,
} from '@registro/contracts';
import { useParams } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { AgendaWeek } from '@/components/agenda-week';
import { AssessmentPapers } from '@/components/assessment-papers';
import { DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading, Stepper } from '@/components/ui';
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
  const { call, can, directory, me, subjectName } = useSession();
  const toast = useToast();
  const [monday, setMonday] = useState(mondayOf(todayIso()));
  const myPosts = (directory?.teachings ?? []).filter(
    (t) => t.classGroupId === classId && t.teacherId === me.user.id,
  );
  const mine = [...new Set(myPosts.map((t) => t.subjectId))];
  /** The study groups the teacher teaches in this class: a test may be for one of them only. */
  const myGroupIds = [
    ...new Set(myPosts.map((t) => t.studyGroupId).filter((g): g is string => Boolean(g))),
  ];
  const { data: groups } = useLoad(
    () =>
      myGroupIds.length > 0
        ? call('/study-groups', { schema: z.array(StudyGroupSchema) })
        : Promise.resolve([]),
    [call, myGroupIds.length > 0],
  );
  const groupName = (id: string) => groups?.find((g) => g.id === id)?.name ?? 'gruppo';
  const [draft, setDraft] = useState({
    subjectId: mine[0] ?? '',
    date: stepSchoolDay(todayIso(), 1),
    kind: 'written',
    description: '',
    studyGroupId: WHOLE_CLASS as string,
  });
  const [check, setCheck] = useState<AssessmentCheck | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [papersOf, setPapersOf] = useState<string | null>(null);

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
        ...(draft.studyGroupId !== WHOLE_CLASS ? { studyGroupId: draft.studyGroupId } : {}),
      },
    })
      .then((c) => active && setCheck(c))
      .catch(() => active && setCheck(null));
    return () => {
      active = false;
    };
  }, [call, classId, draft.subjectId, draft.date, draft.kind, draft.studyGroupId]);

  async function plan(e: FormEvent) {
    e.preventDefault();
    const ok = await toast.run(
      () =>
        call('/assessments', {
          method: 'POST',
          body: {
            classGroupId: classId,
            subjectId: draft.subjectId,
            date: draft.date,
            kind: draft.kind,
            description: draft.description,
            ...(draft.studyGroupId !== WHOLE_CLASS ? { studyGroupId: draft.studyGroupId } : {}),
          },
        }),
      'Verifica in agenda: la vedono anche studenti e famiglie',
    );
    if (ok) {
      setMonday(mondayOf(draft.date));
      setDraft((d) => ({ ...d, description: '' }));
      void reload();
    }
  }

  // The teacher's own tests; the presidenza sees every test of the class, for the paper.
  const mineThisWeek = (data?.assessments ?? []).filter(
    (a) => (a.teacherId === me.user.id || can.presidenza) && !a.cancellation,
  );
  const papers = data?.assessments.find((a) => a.id === papersOf) ?? null;

  return (
    <>
      <div className="cols">
        <Block
          title={`Settimana dal ${shortDate(monday).slice(4)} al ${shortDate(addDays(monday, 4)).slice(4)}`}
          className="wide"
          action={
            <Stepper
              unit="Settimana"
              current="Questa settimana"
              onPrevious={() => setMonday(addDays(monday, -7))}
              onCurrent={() => setMonday(mondayOf(todayIso()))}
              onNext={() => setMonday(addDays(monday, 7))}
            />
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
                    {a.studyGroupId ? ` (solo ${groupName(a.studyGroupId)})` : ''}
                    <small>
                      {a.description || 'Senza descrizione'}
                      {a.papersReleasedAt ? ' · prova visibile alla classe' : ''}
                    </small>
                  </div>
                  <button
                    type="button"
                    className="btn small line"
                    onClick={() => setPapersOf(a.id)}
                  >
                    <PaperclipIcon size={16} aria-hidden="true" /> Prova
                  </button>
                  {a.teacherId === me.user.id ? (
                    <button
                      type="button"
                      className="btn small ghost"
                      onClick={() => setCancelling(a.id)}
                    >
                      Annulla
                    </button>
                  ) : null}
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
              <SelectField
                label="Materia"
                value={draft.subjectId}
                onChange={(v) => setDraft({ ...draft, subjectId: v })}
                options={mine.map((s) => [s, subjectName(s)] as const)}
              />
              <div className="form-row">
                <DateField
                  label="Giorno"
                  required
                  value={draft.date}
                  min={todayIso()}
                  onChange={(d) => d && setDraft({ ...draft, date: d })}
                />
                <SelectField
                  label="Tipo"
                  value={draft.kind}
                  onChange={(v) => setDraft({ ...draft, kind: v })}
                  options={Object.entries(ASSESSMENT_KIND_LABELS).map(([k, v]) => [k, v] as const)}
                />
              </div>
              {myGroupIds.length > 0 ? (
                <SelectField
                  label="Per chi"
                  value={draft.studyGroupId}
                  onChange={(v) => setDraft({ ...draft, studyGroupId: v })}
                  options={[
                    [WHOLE_CLASS, 'Tutta la classe'] as const,
                    ...myGroupIds.map((g) => [g, `Solo il gruppo ${groupName(g)}`] as const),
                  ]}
                />
              ) : null}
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
                  <p className="callout green" role="status">
                    <CheckCircleIcon size={18} weight="fill" aria-hidden="true" />
                    <span>
                      {capital(longDate(draft.date))}: si può.{' '}
                      {check.limits.countedKinds.some((k) => k === draft.kind) ? (
                        <>
                          Il collegio ammette {check.limits.maxPerDay} verifiche al giorno
                          {check.limits.maxPerWeek
                            ? ` e ${check.limits.maxPerWeek} a settimana`
                            : ''}
                          {draft.studyGroupId !== WHOLE_CLASS
                            ? ' per ogni studente del gruppo'
                            : ''}
                          .
                        </>
                      ) : (
                        'Questo tipo di verifica non conta nei limiti della scuola.'
                      )}
                    </span>
                  </p>
                ) : (
                  <div className="callout red" role="alert">
                    <WarningCircleIcon size={18} weight="fill" aria-hidden="true" />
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
      {papers ? (
        <Dialog
          title={`La prova: ${ASSESSMENT_KIND_LABELS[papers.kind]} di ${subjectName(papers.subjectId)}, ${formatDate(papers.date)}`}
          onClose={() => setPapersOf(null)}
        >
          <AssessmentPapers assessment={papers} manage onChanged={() => void reload()} />
        </Dialog>
      ) : null}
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

const WHOLE_CLASS = 'class';
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
