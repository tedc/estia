'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Command, useCommands } from '@/components/palette';
import { loadDay } from '@/components/register/day-data';
import { HoursTable } from '@/components/register/hours-table';
import { RollCall } from '@/components/register/roll-call';
import {
  Annotations,
  DayNotes,
  DueHomework,
  MandatoryHours,
} from '@/components/register/side-panels';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  capitalize,
  GRADE_KIND_LABELS,
  longDate,
  nowClock,
  ordinal,
  stepSchoolDay,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import { describeQuick, parseQuick } from '@/lib/quick';
import { bellSchedule, currentSlot } from '@/lib/slots';

/** The class register for one day: hours and signatures, roll call of the chosen hour, notes. */
export default function ClassDayPage() {
  const { id: classId } = useParams<{ id: string }>();
  const { call, me, directory } = useSession();
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [slot, setSlot] = useState<number>(() => currentSlot(bellSchedule([]), nowClock()) ?? 1);

  // `?ora=3` from the cockpit opens that hour; read once, without a Suspense boundary.
  const chosen = useRef(false);
  useEffect(() => {
    const ora = Number(new URLSearchParams(window.location.search).get('ora'));
    if (ora >= 1 && ora <= 12) {
      chosen.current = true;
      setSlot(ora);
    }
  }, []);

  const { data, error, reload } = useLoad(
    () => loadDay(call, classId, date, slot),
    [call, classId, date, slot],
  );

  // Without a chosen hour, follow the bell schedule: the hour running now.
  useEffect(() => {
    if (chosen.current || !data || date !== todayIso()) return;
    chosen.current = true;
    const running = currentSlot(data.bells, nowClock());
    if (running) setSlot(running);
  }, [data, date]);

  const gradeSubjectId = useMemo(() => {
    const mine = (directory?.teachings ?? [])
      .filter((t) => t.classGroupId === classId && t.teacherId === me.user.id)
      .map((t) => t.subjectId);
    if (!data) return mine[0] ?? null;
    const lesson = data.lessons.find((l) => l.slot === slot && !l.cancellation);
    if (lesson && (mine.includes(lesson.subjectId) || lesson.signedBy.includes(me.user.id)))
      return lesson.subjectId;
    const planned = data.timetable.entries.find(
      (e) => e.slot === slot && e.weekday === weekdayOf(date) && e.teacherId === me.user.id,
    );
    const sub = data.substitutions.find(
      (s) => s.slot === slot && s.substituteId === me.user.id && !s.cancellation,
    );
    return planned?.subjectId ?? sub?.subjectId ?? mine[0] ?? null;
  }, [data, directory, classId, me.user.id, slot, date]);

  const quick = useCallback(
    (query: string): Command[] => {
      if (!data) return [];
      const people = data.rollCall.students.map((s) => ({
        id: s.studentId,
        givenName: s.givenName,
        familyName: s.familyName,
      }));
      return parseQuick(query, people).map((q, i) => ({
        id: `quick-${i}`,
        label: describeQuick(q, GRADE_KIND_LABELS),
        group: `Appello della ${ordinal(slot)} ora`,
        run: () => {
          const studentId = q.person.id;
          const a = q.action;
          const events = data.attendance.filter(
            (e) => e.studentId === studentId && e.date === date && !e.cancellation,
          );
          const cancel = (kinds: string[]) =>
            events
              .filter((e) => kinds.includes(e.kind))
              .map((e) =>
                call(`/attendance-events/${e.id}/cancel`, {
                  method: 'POST',
                  body: { reason: 'Corretto durante l’appello' },
                }),
              );
          const action = async () => {
            if (a.kind === 'absent') {
              await Promise.all(cancel(['late_entry', 'early_exit']));
              await call('/attendance-events', {
                method: 'POST',
                body: { studentId, date, kind: 'absence' },
              });
            } else if (a.kind === 'present') {
              await Promise.all(cancel(['absence', 'late_entry', 'early_exit']));
            } else if (a.kind === 'late' || a.kind === 'exit') {
              const kind = a.kind === 'late' ? 'late_entry' : 'early_exit';
              await Promise.all(cancel(['absence', kind]));
              await call('/attendance-events', {
                method: 'POST',
                body: {
                  studentId,
                  date,
                  kind,
                  clockTime: a.clock ?? nowClock(),
                  authorisation: { kind: 'teacher' },
                  strict: true,
                },
              });
            } else {
              if (!gradeSubjectId) throw new Error('Non insegni una materia in questa classe.');
              await call('/grades', {
                method: 'POST',
                body: {
                  studentId,
                  subjectId: gradeSubjectId,
                  date,
                  kind: a.gradeKind,
                  written: a.written,
                },
              });
            }
          };
          void toast.run(action, describeQuick(q, GRADE_KIND_LABELS)).then((ok) => {
            if (ok) void reload();
          });
        },
      }));
    },
    [data, slot, date, call, toast, reload, gradeSubjectId],
  );
  const commands = useMemo<Command[]>(
    () => [
      {
        id: 'prev-day',
        label: 'Giorno precedente',
        group: 'Registro',
        run: () => setDate((d) => stepSchoolDay(d, -1)),
      },
      {
        id: 'next-day',
        label: 'Giorno successivo',
        group: 'Registro',
        run: () => setDate((d) => stepSchoolDay(d, 1)),
      },
      { id: 'today', label: 'Torna a oggi', group: 'Registro', run: () => setDate(todayIso()) },
      ...Array.from({ length: 8 }, (_, i) => ({
        id: `slot-${i + 1}`,
        label: `Appello della ${ordinal(i + 1)} ora`,
        group: 'Registro',
        run: () => setSlot(i + 1),
      })),
    ],
    [],
  );
  useCommands(commands, quick);

  const isToday = date === todayIso();
  return (
    <>
      <div className="actions" style={{ marginTop: 18 }}>
        <button
          type="button"
          className="btn ghost small icon"
          aria-label="Giorno precedente"
          onClick={() => setDate(stepSchoolDay(date, -1))}
        >
          ‹
        </button>
        <label className="sr-only" htmlFor="day">
          Giorno
        </label>
        <input
          id="day"
          type="date"
          className="input small"
          style={{ width: 'auto' }}
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        <button
          type="button"
          className="btn ghost small icon"
          aria-label="Giorno successivo"
          onClick={() => setDate(stepSchoolDay(date, 1))}
        >
          ›
        </button>
        <strong>{capitalize(longDate(date))}</strong>
        {!isToday ? (
          <button type="button" className="btn small line" onClick={() => setDate(todayIso())}>
            Oggi
          </button>
        ) : null}
      </div>

      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading text="Apro il registro della giornata…" />
      ) : (
        <>
          <Block
            title="Ore della giornata"
            hint={
              data.hasBells
                ? 'Firme, argomenti e compiti di tutti i docenti della classe'
                : 'Orari delle ore stimati: la segreteria non ha ancora inserito le campanelle'
            }
          >
            <HoursTable
              classId={classId}
              date={date}
              data={data}
              selected={slot}
              onSelect={(s) => {
                chosen.current = true;
                setSlot(s);
              }}
              onChanged={() => void reload()}
            />
          </Block>
          <div className="cols">
            <Block
              title={`Appello della ${ordinal(slot)} ora`}
              hint={`${data.bells[slot - 1]?.startsAt ?? ''}–${data.bells[slot - 1]?.endsAt ?? ''}. Scegli l’ora dalla tabella sopra, o scrivi con ⌘K «Neri assente».`}
              className="wide"
            >
              <RollCall
                classId={classId}
                date={date}
                slot={slot}
                data={data}
                gradeSubjectId={gradeSubjectId}
                onChanged={() => void reload()}
              />
            </Block>
            <aside>
              <Annotations
                classId={classId}
                date={date}
                data={data}
                onChanged={() => void reload()}
              />
              <DayNotes classId={classId} date={date} data={data} onChanged={() => void reload()} />
              <MandatoryHours data={data} />
              <DueHomework data={data} />
            </aside>
          </div>
        </>
      )}
    </>
  );
}
