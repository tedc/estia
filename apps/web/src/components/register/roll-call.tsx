'use client';

import {
  type AttendanceEvent,
  ClassSubjectAbsencesSchema,
  type ExitClearance,
  type RollCallEntry,
} from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import Link from 'next/link';
import { type FormEvent, type KeyboardEvent, useId, useState } from 'react';
import { SelectField, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Avatar, Dialog, GradeChip, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  addDays,
  EXEMPTION_LABELS,
  GRADE_KIND_LABELS,
  gradeDetail,
  nowClock,
  OUT_OF_CLASS_LABELS,
  ordinal,
  PERMISSION_LABELS,
  PRESENCE_LABELS,
  RELIGION_LABELS,
  recentAttendanceText,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import type { DayData } from './day-data';
import { CancelDialog } from './hours-table';
import { SubjectHours } from './subject-hours';

const CORRECTION = { reason: 'Corretto durante l’appello' };
const HEAT = 30;

type Editing = { studentId: string; kind: 'late_entry' | 'early_exit' } | null;

/**
 * The roll call of the selected hour: one tap for present or absent, the clock time for late
 * entries and early exits, a grade written in the cell. Keys on a row: P, A, E, U.
 */
export function RollCall({
  classId,
  date,
  slot,
  data,
  gradeSubjectId,
  clearance = null,
  onChanged,
}: {
  classId: string;
  date: string;
  slot: number;
  data: DayData;
  gradeSubjectId: string | null;
  /** The class leaves early that day (SUB-10): who may leave with it. */
  clearance?: ExitClearance | null;
  onChanged: () => void;
}) {
  const { call, can, directory, personName, subjectName, me } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [gradeKind, setGradeKind] = useState<'oral' | 'written' | 'practical' | 'graphic'>('oral');
  const [outOfClass, setOutOfClass] = useState<RollCallEntry | null>(null);
  const [cancelOut, setCancelOut] = useState<string | null>(null);
  // The grade cells the API refused, by student, with its message.
  const [refused, setRefused] = useState<Record<string, string>>({});
  const refusedId = useId();
  const presidenza = (directory?.members ?? []).filter((m) =>
    ['principal', 'vice_principal'].includes(m.role),
  );
  const isToday = date === todayIso();
  // The hours of this subject each student missed this year (REG-9), on their name.
  const missed = useLoad(
    async () =>
      gradeSubjectId
        ? call(`/classes/${classId}/subject-absences?subjectId=${gradeSubjectId}`, {
            schema: ClassSubjectAbsencesSchema,
          }).catch(() => null)
        : null,
    [call, classId, gradeSubjectId, data],
  );

  /**
   * Closes the form of a late entry or an early exit (Salva, Annulla, Esc): focus goes back to
   * the «Entrata» or «Uscita» button of that student, never to the page (A11Y-7).
   */
  function closeEditing() {
    const was = editing;
    setEditing(null);
    if (was)
      focusWhenReady(() =>
        document.querySelector<HTMLButtonElement>(
          `button[data-timed="${was.studentId}:${was.kind}"]`,
        ),
      );
  }

  const dayEvents = (studentId: string) =>
    data.attendance.filter((a) => a.studentId === studentId && a.date === date && !a.cancellation);
  const days: string[] = [];
  for (let d = date; days.length < HEAT; d = addDays(d, -1)) if (weekdayOf(d) <= 5) days.unshift(d);

  /** «Rossi Mario»: errors say which student they concern (WCAG 3.3.1). */
  const nameOf = (studentId: string) => {
    const s = data.rollCall.students.find((x) => x.studentId === studentId);
    return s ? `${s.familyName} ${s.givenName}` : 'lo studente';
  };
  async function run(
    calls: [string, unknown][],
    done: string,
    what?: string,
    onError?: (message: string) => void,
  ) {
    let missingVisto = false;
    const ok = await toast.run(
      async () => {
        for (const [path, body] of calls) {
          const answer = await call<{ warning?: string } | undefined>(path, {
            method: 'POST',
            body,
          });
          // Recorded because the school only warns (SUB-10): say it, the minor stays supervised.
          if (answer?.warning === 'exit_clearance_missing') missingVisto = true;
        }
      },
      done,
      { ...(what ? { what } : {}), onError: (_e, message) => onError?.(message) },
    );
    if (ok && missingVisto)
      toast.ok(`${done}, ma manca il visto della famiglia: verifica chi lo accompagna.`);
    if (ok) onChanged();
    return ok;
  }
  const cancelAll = (studentId: string, kinds?: string[]): [string, unknown][] =>
    dayEvents(studentId)
      .filter((a) => !kinds || kinds.includes(a.kind))
      .map((a) => [`/attendance-events/${a.id}/cancel`, CORRECTION]);

  function present(studentId: string) {
    const calls = cancelAll(studentId);
    if (calls.length > 0) void run(calls, 'Presente', `Presenza di ${nameOf(studentId)}`);
  }
  function absent(studentId: string) {
    if (dayEvents(studentId).some((a) => a.kind === 'absence')) return;
    void run(
      [...cancelAll(studentId), ['/attendance-events', { studentId, date, kind: 'absence' }]],
      'Assenza registrata',
      `Assenza di ${nameOf(studentId)}`,
    );
  }
  async function saveTimed(e: FormEvent<HTMLFormElement>, studentId: string, kind: string) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const by = String(form.get('by') ?? 'teacher');
    const ok = await run(
      [
        ...cancelAll(studentId, ['absence', kind]),
        [
          '/attendance-events',
          {
            studentId,
            date,
            kind,
            clockTime: String(form.get('clock')),
            authorisation:
              by === 'teacher' ? { kind: 'teacher' } : { kind: 'admin', by: by.slice(6) },
            strict: true,
          },
        ],
      ],
      kind === 'late_entry' ? 'Entrata registrata' : 'Uscita registrata',
      `${kind === 'late_entry' ? 'Entrata' : 'Uscita'} di ${nameOf(studentId)}`,
    );
    if (ok) closeEditing();
  }
  function applyPermission(studentId: string, permissionId: string) {
    void run(
      [
        ...cancelAll(studentId, ['absence']),
        [
          '/attendance-events',
          { studentId, date, kind: 'early_exit', standingPermissionId: permissionId },
        ],
      ],
      'Permesso applicato',
      `Permesso di uscita di ${nameOf(studentId)}`,
    );
  }
  async function grade(e: FormEvent<HTMLFormElement>, studentId: string) {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem('written') as HTMLInputElement | null;
    const written = input?.value.trim();
    if (!written || !gradeSubjectId) return;
    const ok = await run(
      [['/grades', { studentId, subjectId: gradeSubjectId, date, kind: gradeKind, written }]],
      `Voto ${written} registrato`,
      `Voto di ${nameOf(studentId)}, ${(GRADE_KIND_LABELS[gradeKind] ?? gradeKind).toLowerCase()}`,
      (message) => setRefused((prev) => ({ ...prev, [studentId]: message })),
    );
    if (ok && input) {
      input.value = '';
      clearRefused(studentId);
    }
  }
  function clearRefused(studentId: string) {
    setRefused((prev) => {
      if (!(studentId in prev)) return prev;
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
  }
  function onRowKey(e: KeyboardEvent, entry: RollCallEntry) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const k = e.key.toLowerCase();
    if (k === 'p') present(entry.studentId);
    else if (k === 'a') absent(entry.studentId);
    else if (k === 'e') setEditing({ studentId: entry.studentId, kind: 'late_entry' });
    else if (k === 'u') setEditing({ studentId: entry.studentId, kind: 'early_exit' });
    else return;
    e.preventDefault();
  }

  const students = data.rollCall.students;
  const count = (s: string) => students.filter((x) => x.status === s).length;
  const todaysGrades = data.grades.filter(
    (g) => g.date === date && g.subjectId === gradeSubjectId && !g.cancellation,
  );

  return (
    <>
      <div className="actions" style={{ margin: '10px 0 4px', justifyContent: 'space-between' }}>
        <span className="label">
          In aula {count('present')} su {students.length}
          {count('absent') ? `, assenti ${count('absent')}` : ''}
          {count('out_of_class') ? `, fuori classe ${count('out_of_class')}` : ''}
          {count('not_yet_entered') ? `, da entrare ${count('not_yet_entered')}` : ''}
          {count('exited') ? `, usciti ${count('exited')}` : ''}
          {data.rollCall.religionHour && count('not_attending_religion')
            ? `, non si avvalgono di religione ${count('not_attending_religion')}`
            : ''}
          . Tasti sulla riga: <span className="kbd">P</span> <span className="kbd">A</span>{' '}
          <span className="kbd">E</span> <span className="kbd">U</span>
        </span>
        {gradeSubjectId ? (
          <SelectField
            label={`Voti di ${subjectName(gradeSubjectId)}`}
            className="compact inline-label"
            value={gradeKind}
            onChange={(k) => setGradeKind(k as typeof gradeKind)}
            options={Object.entries(GRADE_KIND_LABELS).map(([k, v]) => [k, v] as const)}
          />
        ) : null}
      </div>
      <Scroll>
        <table className="table">
          <caption className="sr-only">Appello della {ordinal(slot)} ora</caption>
          <thead>
            <tr>
              <th scope="col">Studente</th>
              <th scope="col">Ultimi {HEAT} giorni</th>
              <th scope="col">In aula</th>
              {gradeSubjectId ? <th scope="col">Voto</th> : null}
              <th scope="col">Da sapere</th>
            </tr>
          </thead>
          <tbody>
            {students.map((entry) => {
              const events = dayEvents(entry.studentId);
              const absence = events.find((a) => a.kind === 'absence');
              const late = events.find((a) => a.kind === 'late_entry');
              const exit = events.find((a) => a.kind === 'early_exit');
              const isEditing = editing?.studentId === entry.studentId ? editing : null;
              const history = data.attendance.filter(
                (a) => a.studentId === entry.studentId && !a.cancellation,
              );
              const recent = history.filter((a) => days.includes(a.date));
              const name = `${entry.familyName} ${entry.givenName}`;
              const grades = todaysGrades.filter((g) => g.studentId === entry.studentId);
              const permissionExit = entry.permissions.find((p) => p.kind === 'early_exit');
              return (
                <tr
                  key={entry.studentId}
                  className={entry.status === 'out_of_class' ? 'soft' : undefined}
                >
                  <th scope="row">
                    <div className="who">
                      <Avatar givenName={entry.givenName} familyName={entry.familyName} />
                      <Link href={`/studenti/${entry.studentId}`} className="quiet-link">
                        {name}
                      </Link>
                      {gradeSubjectId ? (
                        <SubjectHours
                          totals={missed.data?.students.find(
                            (x) => x.studentId === entry.studentId,
                          )}
                          subjectName={subjectName(gradeSubjectId)}
                        />
                      ) : null}
                    </div>
                  </th>
                  <td>
                    {/* Absence a full red bar, late or early a short amber one: by height too. */}
                    <span className="heat" aria-hidden="true">
                      {days.map((d) => {
                        const ev = history.filter((a) => a.date === d);
                        const cls = ev.some((a) => a.kind === 'absence')
                          ? 'a'
                          : ev.length > 0
                            ? 'l'
                            : undefined;
                        return <i key={d} className={cls} />;
                      })}
                    </span>
                    <span className="sr-only">
                      {recentAttendanceText(
                        recent.filter((a) => a.kind === 'absence').length,
                        recent.filter((a) => a.kind === 'late_entry' || a.kind === 'early_exit')
                          .length,
                        HEAT,
                      )}
                    </span>
                  </td>
                  <td>
                    {isEditing ? (
                      <form
                        className="actions"
                        onSubmit={(e) => void saveTimed(e, entry.studentId, isEditing.kind)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            closeEditing();
                          }
                        }}
                      >
                        <span className="label">
                          {isEditing.kind === 'late_entry' ? 'Entra alle' : 'Esce alle'}
                        </span>
                        <TimeField
                          label="Ora effettiva"
                          hideLabel
                          name="clock"
                          required
                          autoFocus
                          className="compact"
                          defaultValue={
                            isEditing.kind === 'early_exit' && permissionExit
                              ? permissionExit.clockTime
                              : isToday
                                ? nowClock()
                                : data.bells[slot - 1]?.startsAt
                          }
                        />
                        <SelectField
                          label="Chi autorizza"
                          hideLabel
                          name="by"
                          required
                          className="compact"
                          options={[
                            ['teacher', 'Autorizzo io'] as const,
                            ...presidenza.map((p) => [`admin:${p.userId}`, p.displayName] as const),
                          ]}
                        />
                        <button type="submit" className="btn small accent">
                          Salva
                        </button>
                        <button type="button" className="btn small ghost" onClick={closeEditing}>
                          Annulla
                        </button>
                      </form>
                    ) : entry.status === 'out_of_class' ? (
                      <span className="actions">
                        <span className="tag accent">
                          Fuori classe: {OUT_OF_CLASS_LABELS[entry.activity ?? 'other']}
                        </span>
                        {(() => {
                          const record = data.outOfClass.find(
                            (o) =>
                              o.studentId === entry.studentId &&
                              !o.cancellation &&
                              o.fromSlot <= slot &&
                              slot <= o.toSlot,
                          );
                          return record && (can.office || record.recordedBy === me.user.id) ? (
                            <button
                              type="button"
                              className="btn small ghost"
                              aria-label={`Annulla il fuori classe di ${name}`}
                              onClick={() => setCancelOut(record.id)}
                            >
                              Annulla
                            </button>
                          ) : null;
                        })()}
                      </span>
                    ) : (
                      <fieldset
                        className="presence"
                        style={{ border: 0, margin: 0 }}
                        onKeyDown={(e) => onRowKey(e, entry)}
                      >
                        <legend className="sr-only">Presenza di {name}</legend>
                        <button
                          type="button"
                          className="p"
                          aria-pressed={!absence && !late && !exit}
                          onClick={() => present(entry.studentId)}
                        >
                          Presente
                        </button>
                        <button
                          type="button"
                          className="a"
                          aria-pressed={Boolean(absence)}
                          onClick={() => absent(entry.studentId)}
                        >
                          Assente
                        </button>
                        <button
                          type="button"
                          className="l"
                          aria-pressed={Boolean(late)}
                          data-timed={`${entry.studentId}:late_entry`}
                          onClick={() =>
                            setEditing({ studentId: entry.studentId, kind: 'late_entry' })
                          }
                        >
                          {late?.clockTime ? `Entrato ${late.clockTime}` : 'Entrata'}
                        </button>
                        <button
                          type="button"
                          className="l"
                          aria-pressed={Boolean(exit)}
                          data-timed={`${entry.studentId}:early_exit`}
                          onClick={() =>
                            setEditing({ studentId: entry.studentId, kind: 'early_exit' })
                          }
                        >
                          {exit?.clockTime ? `Uscito ${exit.clockTime}` : 'Uscita'}
                        </button>
                      </fieldset>
                    )}
                  </td>
                  {gradeSubjectId ? (
                    <td>
                      <form
                        className="actions"
                        onSubmit={(e) => void grade(e, entry.studentId)}
                        style={{ flexWrap: 'nowrap' }}
                      >
                        {grades.map((g) => (
                          <GradeChip
                            key={g.id}
                            written={g.written}
                            value={g.value}
                            detail={gradeDetail(g)}
                          />
                        ))}
                        <input
                          name="written"
                          className="cell"
                          style={{ width: 56 }}
                          placeholder="voto"
                          aria-label={`Voto di ${name}, Invio per salvare`}
                          aria-invalid={refused[entry.studentId] ? true : undefined}
                          aria-describedby={
                            refused[entry.studentId] ? `${refusedId}-${entry.studentId}` : undefined
                          }
                          onInput={() => clearRefused(entry.studentId)}
                          maxLength={10}
                          autoComplete="off"
                        />
                        {refused[entry.studentId] ? (
                          <span id={`${refusedId}-${entry.studentId}`} className="sr-only">
                            {refused[entry.studentId]}
                          </span>
                        ) : null}
                      </form>
                    </td>
                  ) : null}
                  <td>
                    <div className="tags">
                      {entry.status !== 'present' &&
                      entry.status !== 'out_of_class' &&
                      entry.status !== 'absent' ? (
                        <span className="tag">{PRESENCE_LABELS[entry.status] ?? entry.status}</span>
                      ) : null}
                      {entry.religionChoice ? (
                        <span className="tag">{RELIGION_LABELS[entry.religionChoice]}</span>
                      ) : null}
                      {entry.exemptions.map((x) => (
                        <span key={x} className="tag">
                          {EXEMPTION_LABELS[x]}
                        </span>
                      ))}
                      {(() => {
                        const row = clearance?.students.find(
                          (r) => r.studentId === entry.studentId,
                        );
                        // Absent or already gone: neither leaves with the class nor stays.
                        if (!row || row.away !== null) return null;
                        return row.status === 'may_leave' ? (
                          <span className="tag green">
                            Esce con la classe alle {clearance?.leavesAt ?? '—'}
                          </span>
                        ) : (
                          <span className="tag red">Resta a scuola: manca il visto</span>
                        );
                      })()}
                      {entry.permissions.map((p) => (
                        <span key={p.id} className="tag amber">
                          {PERMISSION_LABELS[p.kind]} alle {p.clockTime}, permesso
                        </span>
                      ))}
                      {permissionExit && !exit ? (
                        <button
                          type="button"
                          className="btn small line"
                          onClick={() => applyPermission(entry.studentId, permissionExit.id)}
                        >
                          Applica il permesso
                        </button>
                      ) : null}
                      {[late, exit].filter(Boolean).map((ev) => (
                        <TimedNote
                          key={(ev as AttendanceEvent).id}
                          event={ev as AttendanceEvent}
                          personName={personName}
                          me={me.user.id}
                        />
                      ))}
                      {absence && !absence.justified ? (
                        <span className="tag amber">Da giustificare</span>
                      ) : null}
                      <button
                        type="button"
                        className="btn small ghost"
                        onClick={() => setOutOfClass(entry)}
                      >
                        Fuori classe…
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Scroll>
      <p className="hint heat-legend">
        Ultimi {HEAT} giorni:{' '}
        <span className="heat" aria-hidden="true">
          <i className="a" />
        </span>{' '}
        assenza,{' '}
        <span className="heat" aria-hidden="true">
          <i className="l" />
        </span>{' '}
        entrata o uscita fuori orario.
      </p>
      {students.length === 0 ? (
        <p className="empty">
          Nessuno studente iscritto in questa data. La segreteria iscrive gli studenti.
        </p>
      ) : null}
      {cancelOut ? (
        <CancelDialog
          title="Annulla il fuori classe"
          hint="Lo studente torna in aula per quelle ore; l’annotazione resta come annullata."
          onClose={() => setCancelOut(null)}
          onConfirm={async (reason) => {
            if (
              await run(
                [[`/out-of-class/${cancelOut}/cancel`, { reason }]],
                'Fuori classe annullato',
              )
            )
              setCancelOut(null);
          }}
        />
      ) : null}
      {outOfClass ? (
        <OutOfClassDialog
          entry={outOfClass}
          date={date}
          slot={slot}
          onClose={() => setOutOfClass(null)}
          onSaved={() => {
            setOutOfClass(null);
            onChanged();
          }}
          classId={classId}
        />
      ) : null}
    </>
  );
}

function TimedNote({
  event,
  personName,
  me,
}: {
  event: AttendanceEvent;
  personName: (id: string) => string;
  me: string;
}) {
  const who = event.authorisation
    ? event.authorisation.by === me
      ? 'da te'
      : `da ${personName(event.authorisation.by)}`
    : '';
  return (
    <span className={`tag${event.requiresJustification && !event.justified ? ' amber' : ''}`}>
      {event.kind === 'late_entry' ? 'Entrata' : 'Uscita'} alle {event.clockTime}
      {who ? `, autorizzata ${who}` : ''}
      {event.requiresJustification && !event.justified ? ', da giustificare' : ''}
    </span>
  );
}

function OutOfClassDialog({
  entry,
  date,
  slot,
  onClose,
  onSaved,
}: {
  entry: RollCallEntry;
  date: string;
  slot: number;
  classId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const note = String(form.get('note') ?? '').trim();
    const ok = await toast.run(
      () =>
        call('/out-of-class', {
          method: 'POST',
          body: {
            studentId: entry.studentId,
            date,
            fromSlot: Number(form.get('fromSlot')),
            toSlot: Number(form.get('toSlot')),
            kind: form.get('kind'),
            ...(note ? { note } : {}),
          },
        }),
      'Fuori classe registrato: resta presente ai fini della validità',
    );
    if (ok) onSaved();
  }
  const hours = Array.from({ length: 8 }, (_, i) => i + 1);
  return (
    <Dialog title={`${entry.familyName} ${entry.givenName} fuori classe`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <p className="label">
          Lo studente è a scuola per un’attività: non è un’assenza e non va giustificata.
        </p>
        <SelectField
          label="Attività"
          name="kind"
          defaultValue="pcto"
          options={Object.entries(OUT_OF_CLASS_LABELS)}
        />
        <div className="form-row">
          <SelectField
            label="Dalla"
            name="fromSlot"
            defaultValue={String(slot)}
            options={hours.map((h) => [String(h), `${ordinal(h)} ora`] as const)}
          />
          <SelectField
            label="Alla"
            name="toSlot"
            defaultValue={String(slot)}
            options={hours.map((h) => [String(h), `${ordinal(h)} ora`] as const)}
          />
        </div>
        <label className="field">
          Nota (obbligatoria per «Altra attività»)
          <input name="note" maxLength={500} />
        </label>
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
