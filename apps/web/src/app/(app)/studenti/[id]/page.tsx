'use client';

import {
  DisciplinaryMeasureSchema,
  DisciplineAcknowledgementsSchema,
  ExemptionSchema,
  type HealthNote,
  HealthNoteSchema,
  PlanMeasuresSchema,
  SchoolYearSchema,
  StandingPermissionSchema,
  StudentOverviewSchema,
  StudentPctoSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, type ReactNode, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField, TimeField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { StudentGrades } from '@/components/student-grades';
import { StudentJudgements } from '@/components/student-judgements';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  Meter,
  PageHead,
  Scroll,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ATTENDANCE_LABELS,
  BODY_LABELS,
  EXEMPTION_LABELS,
  formatDate,
  formatInstant,
  formatMinutes,
  HEALTH_LABELS,
  hours,
  MEASURE_KIND_LABELS,
  MEASURE_LABELS,
  noteLabel,
  PERMISSION_LABELS,
  PLAN_LABELS,
  todayIso,
  WEEKDAYS_SHORT,
} from '@/lib/format';
import { MeasureNotice, NoteVisto } from './discipline-paper';
import { SubjectAbsencesBlock } from './subject-absences-block';

type Dialogs = 'measure' | 'exemption' | 'permission' | 'pcto' | 'health' | null;

/** One student as the school sees them: progress, attendance, notes, arrangements, plans. */
export default function StudentPage() {
  const { id } = useParams<{ id: string }>();
  const { call, can, me, className, subjectName, personName } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [health, setHealth] = useState<HealthNote[] | null>(null);
  const [cancel, setCancel] = useState<{ path: string; title: string; health?: boolean } | null>(
    null,
  );

  const { data, error, reload } = useLoad(async () => {
    const soft = <T,>(p: Promise<T>) => p.catch(() => null);
    const [overview, measures, exemptions, permissions, pcto, plans, years, acks] =
      await Promise.all([
        call(`/students/${id}/overview`, { schema: StudentOverviewSchema }),
        soft(
          call(`/students/${id}/disciplinary-measures`, {
            schema: z.array(DisciplinaryMeasureSchema),
          }),
        ),
        soft(call(`/students/${id}/exemptions`, { schema: z.array(ExemptionSchema) })),
        soft(
          call(`/students/${id}/standing-permissions`, {
            schema: z.array(StandingPermissionSchema),
          }),
        ),
        soft(call(`/students/${id}/pcto`, { schema: StudentPctoSchema })),
        soft(call(`/students/${id}/plan-measures`, { schema: PlanMeasuresSchema })),
        call('/school-years', { schema: z.array(SchoolYearSchema) }),
        // Notices of measures and notes between paper and register (HYB-8).
        soft(
          call(`/students/${id}/discipline-acknowledgements`, {
            schema: DisciplineAcknowledgementsSchema,
          }),
        ),
      ]);
    return { overview, measures, exemptions, permissions, pcto, plans, years, acks };
  }, [call, id]);

  async function showHealth() {
    try {
      setHealth(await call(`/students/${id}/health-notes`, { schema: z.array(HealthNoteSchema) }));
    } catch (e) {
      toast.error(e);
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading text="Apro la scheda…" />;
  const { overview } = data;
  const name = `${overview.student.givenName} ${overview.student.familyName}`;
  const v = overview.validity;
  const year =
    data.years.find((y) => y.startsOn <= todayIso() && todayIso() <= y.endsOn) ?? data.years[0];
  const live = overview.attendance.filter((a) => !a.cancellation);
  const toJustify = live.filter((a) => a.requiresJustification && !a.justified);

  return (
    <>
      <PageHead
        crumbs={
          <>
            {overview.classGroupId ? (
              <Link href={`/classi/${overview.classGroupId}`}>
                {className(overview.classGroupId)}
              </Link>
            ) : (
              'Senza classe'
            )}
            <span aria-hidden="true">/</span>
            <span>Scheda studente</span>
          </>
        }
        title={name}
        aside={
          <div className="stats">
            <Stat
              label="Assenze contate"
              value={formatMinutes(v.countedAbsentMinutes)}
              of={
                v.allowedAbsentMinutes !== null ? formatMinutes(v.allowedAbsentMinutes) : undefined
              }
              tone={
                v.status === 'over_limit' ? 'red' : v.status === 'at_risk' ? 'amber' : undefined
              }
            />
            <Stat
              label="Da giustificare"
              value={toJustify.length}
              tone={toJustify.length ? 'amber' : undefined}
            />
            <Stat label="Note" value={overview.notes.filter((n) => !n.cancellation).length} />
          </div>
        }
      />

      <div className="cols">
        <div className="wide">
          {overview.classGroupId ? (
            <SubjectAbsencesBlock
              studentId={id}
              studentName={name}
              classLabel={className(overview.classGroupId)}
            />
          ) : null}
          <StudentJudgements studentId={id} otherwise={<StudentGrades overview={overview} />} />

          <Block title="Assenze, entrate e uscite" hint={validityText(v)}>
            {v.allowedAbsentMinutes ? (
              <Meter
                ratio={v.countedAbsentMinutes / v.allowedAbsentMinutes}
                tone={
                  v.status === 'over_limit' ? 'red' : v.status === 'at_risk' ? 'amber' : undefined
                }
              />
            ) : null}
            {overview.attendance.length === 0 ? (
              <Empty title="Nessuna assenza, entrata o uscita." />
            ) : (
              <Scroll>
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Giorno</th>
                      <th scope="col">Che cosa</th>
                      <th scope="col">Stato</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...overview.attendance].reverse().map((a) => (
                      <tr key={a.id} className={a.cancellation ? 'cancelled' : undefined}>
                        <th scope="row">{formatDate(a.date)}</th>
                        <td>
                          {ATTENDANCE_LABELS[a.kind]}
                          {a.clockTime ? ` alle ${a.clockTime}` : ''}
                          {a.minutes ? (
                            <span className="label"> ({formatMinutes(a.minutes)})</span>
                          ) : null}
                        </td>
                        <td>
                          {a.cancellation ? (
                            <span className="label">Annullata: {a.cancellation.reason}</span>
                          ) : !a.requiresJustification ? (
                            <span className="tag">Con permesso</span>
                          ) : a.justified ? (
                            <span className="tag green">Giustificata</span>
                          ) : (
                            <span className="tag amber">Da giustificare</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            )}
          </Block>

          <Block title="Note">
            {overview.notes.length === 0 ? (
              <Empty title="Nessuna nota." />
            ) : (
              <div className="stack" style={{ marginTop: 12 }}>
                {overview.notes.map((n) => (
                  <div key={n.id} className={`note${n.countsAsDisciplinary ? ' red' : ''}`}>
                    <p style={n.cancellation ? { textDecoration: 'line-through' } : undefined}>
                      {n.text}
                    </p>
                    <p className="label">
                      {noteLabel(n)}, {formatDate(n.date)}, {personName(n.authorId)}
                    </p>
                    <NoteVisto
                      ack={data.acks?.notes.find((a) => a.noteId === n.id)}
                      studentId={id}
                      onChanged={() => void reload()}
                    />
                  </div>
                ))}
              </div>
            )}
          </Block>
        </div>

        <aside aria-label="Piani, salute e provvedimenti">
          <Block
            title="PEI e PDP"
            action={
              <Link className="btn small ghost" href={`/studenti/${id}/piano`}>
                Apri
              </Link>
            }
          >
            {data.plans === null ? (
              <p className="empty">Riservato ai docenti della classe e a chi segue lo studente.</p>
            ) : data.plans.plans.length === 0 ? (
              <p className="empty">Nessun PEI o PDP per questo studente.</p>
            ) : (
              <ul className="plain stack tight" style={{ marginTop: 10 }}>
                {data.plans.plans.map((p) => (
                  <li key={p.id}>
                    <span className="tag accent">{PLAN_LABELS[p.kind]}</span> versione {p.version}
                    {' — '}
                    {!p.approved ? (
                      <span className="tag amber">da approvare</span>
                    ) : p.signed ? (
                      <span className="tag green">firmato</span>
                    ) : (
                      <span className="tag amber">da firmare</span>
                    )}
                  </li>
                ))}
                {data.plans.measures.map((m, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: the list has no ids.
                  <li key={i}>
                    <span className="tag accent">{PLAN_LABELS[m.planKind]}</span> {m.text}
                    <span className="label">
                      {' '}
                      — {MEASURE_LABELS[m.kind]?.toLowerCase()}
                      {m.subjectId ? `, ${subjectName(m.subjectId)}` : ', tutte le materie'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block
            title="Note sanitarie"
            action={
              can.office ? (
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setDialog('health')}
                >
                  Aggiungi
                </button>
              ) : null
            }
          >
            {health === null ? (
              <div style={{ marginTop: 10 }}>
                <p className="label">
                  Le vedono solo i docenti della classe e la segreteria; ogni lettura resta
                  registrata.
                </p>
                <button
                  type="button"
                  className="btn small line"
                  style={{ marginTop: 8 }}
                  onClick={() => void showHealth()}
                >
                  Mostra le note sanitarie
                </button>
              </div>
            ) : health.length === 0 ? (
              <p className="empty">Nessuna nota sanitaria.</p>
            ) : (
              <ul className="plain stack tight" style={{ marginTop: 10 }}>
                {health.map((h) => (
                  <li key={h.id} className={`note${h.kind === 'other' ? '' : ' red'}`}>
                    <p style={h.cancellation ? { textDecoration: 'line-through' } : undefined}>
                      <strong>{HEALTH_LABELS[h.kind]}</strong>: {h.text}
                      <span className="label"> — {formatInstant(h.createdAt)}</span>
                    </p>
                    {h.cancellation ? (
                      <p className="label">Annullata: {h.cancellation.reason}</p>
                    ) : can.office ? (
                      <CancelButton
                        label={`Annulla la nota sanitaria: ${HEALTH_LABELS[h.kind]}`}
                        onClick={() =>
                          setCancel({
                            path: `/health-notes/${h.id}/cancel`,
                            title: 'Annulla la nota sanitaria',
                            health: true,
                          })
                        }
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Section
            title="Provvedimenti disciplinari"
            add={can.office || can.coordinator ? () => setDialog('measure') : undefined}
            rows={data.measures}
            empty="Nessun provvedimento."
            render={(m) => (
              <div className="note red" key={m.id}>
                <p style={m.cancellation ? { textDecoration: 'line-through' } : undefined}>
                  {MEASURE_KIND_LABELS[m.kind]}
                  {m.days ? ` di ${m.days} giorni` : ''}
                </p>
                <p className="label">
                  {BODY_LABELS[m.body]} del {formatDate(m.decidedOn)}
                  {m.startsOn ? `, dal ${formatDate(m.startsOn)}` : ''}
                  {m.endsOn ? ` al ${formatDate(m.endsOn)}` : ''}. {m.description}
                </p>
                {data.acks ? (
                  <MeasureNotice
                    measure={m}
                    ack={data.acks.measures.find((a) => a.measureId === m.id)}
                    channels={data.acks.channels}
                    studentName={name}
                    className={overview.classGroupId ? className(overview.classGroupId) : null}
                    onChanged={() => void reload()}
                  />
                ) : null}
                {m.cancellation ? (
                  <p className="label">Annullato: {m.cancellation.reason}</p>
                ) : can.office ? (
                  <CancelButton
                    label={`Annulla il provvedimento: ${MEASURE_KIND_LABELS[m.kind]} del ${formatDate(m.decidedOn)}`}
                    onClick={() =>
                      setCancel({
                        path: `/disciplinary-measures/${m.id}/cancel`,
                        title: 'Annulla il provvedimento',
                      })
                    }
                  />
                ) : null}
              </div>
            )}
          />

          <Section
            title="Esoneri"
            add={can.office ? () => setDialog('exemption') : undefined}
            rows={data.exemptions}
            empty="Nessun esonero."
            render={(x) => (
              <div className="todo" key={x.id}>
                <div className="what">
                  {EXEMPTION_LABELS[x.kind]}
                  <small>
                    Dal {formatDate(x.startsOn)} al {formatDate(x.endsOn)}
                    {x.note ? `. ${x.note}` : ''}
                    {x.cancellation ? ' (annullato)' : ''}
                  </small>
                </div>
                {can.office && !x.cancellation ? (
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() =>
                      setCancel({ path: `/exemptions/${x.id}/cancel`, title: 'Annulla l’esonero' })
                    }
                  >
                    Annulla
                  </button>
                ) : null}
              </div>
            )}
          />

          <Section
            title="Permessi permanenti"
            add={can.presidenza ? () => setDialog('permission') : undefined}
            rows={data.permissions}
            empty="Nessun permesso."
            render={(p) => (
              <div className="todo" key={p.id}>
                <div className="what">
                  {PERMISSION_LABELS[p.kind]} alle {p.clockTime},{' '}
                  {p.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')}
                  <small>
                    {p.reason}. Dal {formatDate(p.startsOn)} al {formatDate(p.endsOn)}
                    {p.cancellation ? ' (annullato)' : ''}
                  </small>
                </div>
                {can.presidenza && !p.cancellation ? (
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() =>
                      setCancel({
                        path: `/standing-permissions/${p.id}/cancel`,
                        title: 'Revoca il permesso',
                      })
                    }
                  >
                    Revoca
                  </button>
                ) : null}
              </div>
            )}
          />

          <Block
            title="PCTO"
            hint={data.pcto ? `Totale ${hours(data.pcto.totalMinutes)}` : undefined}
            action={
              can.staff ? (
                <button type="button" className="btn small ghost" onClick={() => setDialog('pcto')}>
                  Aggiungi
                </button>
              ) : null
            }
          >
            {!data.pcto || data.pcto.activities.length === 0 ? (
              <p className="empty">Nessuna attività di PCTO registrata.</p>
            ) : (
              <ul className="plain todo-list">
                {data.pcto.activities.map((a) => (
                  <li key={a.id} className="todo">
                    <div
                      className="what"
                      style={a.cancellation ? { textDecoration: 'line-through' } : undefined}
                    >
                      {a.activity}
                      <small>
                        {formatDate(a.startsOn)}–{formatDate(a.endsOn)}, tutor {a.tutorName}
                        {a.cancellation ? `. Annullata: ${a.cancellation.reason}` : ''}
                      </small>
                    </div>
                    <strong className="num">{hours(a.minutes)}</strong>
                    {!a.cancellation && (can.office || a.recordedBy === me.user.id) ? (
                      <CancelButton
                        label={`Annulla l’attività di PCTO: ${a.activity}`}
                        onClick={() =>
                          setCancel({
                            path: `/pcto-activities/${a.id}/cancel`,
                            title: 'Annulla l’attività di PCTO',
                          })
                        }
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Block>
        </aside>
      </div>

      {dialog ? (
        <ArrangementDialog
          kind={dialog}
          studentId={id}
          schoolYearId={year?.id ?? ''}
          notes={overview.notes.filter((n) => n.countsAsDisciplinary && !n.cancellation)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            if (dialog === 'health') void showHealth();
            void reload();
          }}
        />
      ) : null}
      {cancel ? (
        <CancelDialog
          title={cancel.title}
          onClose={() => setCancel(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(cancel.path, { method: 'POST', body: { reason } }),
                'Annullato: resta nello storico con il motivo',
              )
            ) {
              if (cancel.health) void showHealth();
              setCancel(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

/** «Annulla» on one act: the accessible name says which one. */
function CancelButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="btn small ghost"
      aria-label={label}
      onClick={onClick}
      style={{ width: 'fit-content' }}
    >
      Annulla
    </button>
  );
}

function validityText(v: z.infer<typeof StudentOverviewSchema>['validity']): string {
  if (v.status === 'unknown') return 'Il monte ore della classe non è noto: manca l’orario.';
  // A personal monte ore (TT-2): the limit is on the student's own hours, not the class ones.
  const own =
    v.annualMinutesSource === 'personal' ? ' Sul monte ore personale dello studente.' : '';
  if (v.status === 'over_limit') return `Ha superato il limite per la validità dell’anno.${own}`;
  if (v.status === 'at_risk')
    return `Vicino al limite: restano ${formatMinutes(v.remainingMinutes ?? 0)}.${own}`;
  return `Restano ${formatMinutes(v.remainingMinutes ?? 0)} di assenze consentite.${own}`;
}

function Section<T>({
  title,
  rows,
  empty,
  add,
  render,
}: {
  title: string;
  rows: T[] | null;
  empty: string;
  add?: () => void;
  render: (row: T) => ReactNode;
}) {
  return (
    <Block
      title={title}
      action={
        add ? (
          <button type="button" className="btn small ghost" onClick={add}>
            Aggiungi
          </button>
        ) : null
      }
    >
      {rows === null ? (
        <p className="empty">Non visibile con il tuo ruolo.</p>
      ) : rows.length === 0 ? (
        <p className="empty">{empty}</p>
      ) : (
        <div className="stack" style={{ marginTop: 10 }}>
          {rows.map(render)}
        </div>
      )}
    </Block>
  );
}

function ArrangementDialog({
  kind,
  studentId,
  schoolYearId,
  notes,
  onClose,
  onSaved,
}: {
  kind: Exclude<Dialogs, null>;
  studentId: string;
  schoolYearId: string;
  notes: { id: string; text: string; date: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const today = todayIso();
  const titles = {
    measure: 'Nuovo provvedimento disciplinare',
    exemption: 'Nuovo esonero',
    permission: 'Nuovo permesso permanente',
    pcto: 'Nuova attività di PCTO',
    health: 'Nuova nota sanitaria',
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? '').trim();
    const opt = (k: string) => (s(k) ? { [k]: s(k) } : {});
    const requests: Record<typeof kind, [string, unknown]> = {
      measure: [
        '/disciplinary-measures',
        {
          studentId,
          body: s('body'),
          kind: s('kind'),
          decidedOn: s('decidedOn'),
          ...opt('startsOn'),
          ...opt('endsOn'),
          ...(s('days') ? { days: Number(s('days')) } : {}),
          description: s('description'),
          noteIds: f.getAll('noteIds').map(String),
        },
      ],
      exemption: [
        '/exemptions',
        {
          studentId,
          kind: s('kind'),
          startsOn: s('startsOn'),
          endsOn: s('endsOn'),
          ...opt('note'),
        },
      ],
      permission: [
        '/standing-permissions',
        {
          studentId,
          kind: s('kind'),
          weekdays: f.getAll('weekdays').map(Number),
          clockTime: s('clockTime'),
          startsOn: s('startsOn'),
          endsOn: s('endsOn'),
          reason: s('reason'),
          countsAsDerogation: f.get('countsAsDerogation') === 'on',
        },
      ],
      pcto: [
        '/pcto-activities',
        {
          studentId,
          schoolYearId,
          activity: s('activity'),
          startsOn: s('startsOn'),
          endsOn: s('endsOn'),
          hours: Number(s('hours').replace(',', '.')),
          tutorName: s('tutorName'),
        },
      ],
      health: [`/students/${studentId}/health-notes`, { kind: s('kind'), text: s('text') }],
    };
    const [path, body] = requests[kind];
    if (await toast.run(() => call(path, { method: 'POST', body }), 'Registrato')) onSaved();
  }
  const range = (
    <div className="form-row">
      <DateField label="Dal" name="startsOn" defaultValue={today} required={kind !== 'measure'} />
      <DateField label="Al" name="endsOn" required={kind !== 'measure'} />
    </div>
  );
  const select = (name: string, labels: Record<string, string>) => (
    <SelectField
      label="Tipo"
      name={name}
      defaultValue={Object.keys(labels)[0]}
      options={Object.entries(labels).map(([k, v]) => [k, v] as const)}
    />
  );
  return (
    <Dialog title={titles[kind]} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        {kind === 'measure' ? (
          <>
            <SelectField
              label="Organo"
              name="body"
              defaultValue={Object.keys(BODY_LABELS)[0]}
              options={Object.entries(BODY_LABELS).map(([k, v]) => [k, v] as const)}
            />
            {select('kind', MEASURE_KIND_LABELS)}
            <div className="form-row">
              <DateField label="Deciso il" name="decidedOn" defaultValue={today} required />
              <label className="field">
                Giorni (sospensioni)
                <input type="number" name="days" min={1} max={365} />
              </label>
            </div>
            {range}
            <label className="field">
              Motivazione
              <textarea name="description" required minLength={3} />
            </label>
            {notes.length > 0 ? (
              <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="label">Note disciplinari collegate</legend>
                {notes.map((n) => (
                  <Checkbox key={n.id} name="noteIds" value={n.id}>
                    {formatDate(n.date)}: {n.text}
                  </Checkbox>
                ))}
              </fieldset>
            ) : null}
          </>
        ) : null}
        {kind === 'exemption' ? (
          <>
            {select('kind', EXEMPTION_LABELS)}
            {range}
            <label className="field">
              Nota (obbligatoria per «Esonero»)
              <input name="note" maxLength={500} />
            </label>
          </>
        ) : null}
        {kind === 'permission' ? (
          <>
            {select('kind', PERMISSION_LABELS)}
            <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Giorni</legend>
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <Checkbox key={d} name="weekdays" value={String(d)}>
                  {WEEKDAYS_SHORT[d]}
                </Checkbox>
              ))}
            </fieldset>
            <TimeField label="Ora" name="clockTime" required />
            {range}
            <label className="field">
              Motivo
              <input name="reason" required minLength={3} maxLength={500} />
            </label>
            <Checkbox name="countsAsDerogation">Rientra nelle deroghe del collegio</Checkbox>
          </>
        ) : null}
        {kind === 'pcto' ? (
          <>
            <label className="field">
              Attività
              <input name="activity" required minLength={3} maxLength={500} />
            </label>
            {range}
            <div className="form-row">
              <label className="field">
                Ore
                <input name="hours" inputMode="decimal" required />
              </label>
              <label className="field">
                Tutor
                <input name="tutorName" required minLength={2} />
              </label>
            </div>
          </>
        ) : null}
        {kind === 'health' ? (
          <>
            {select('kind', HEALTH_LABELS)}
            <label className="field">
              Che cosa sapere
              <textarea name="text" required minLength={3} maxLength={2000} />
            </label>
          </>
        ) : null}
        <div className="actions">
          <button type="submit" className="btn accent">
            Registra
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Annulla
          </button>
        </div>
      </form>
    </Dialog>
  );
}
