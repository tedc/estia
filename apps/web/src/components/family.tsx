'use client';

import {
  AgendaSchema,
  type AttendanceEvent,
  ClassTimetableSchema,
  SlotTimeSchema,
  StudentOverviewSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import {
  ATTENDANCE_LABELS,
  addDays,
  capitalize,
  formatMinutes,
  JUSTIFICATION_MOTIVE_LABELS,
  longDate,
  todayIso,
} from '@/lib/format';
import { bellSchedule } from '@/lib/slots';
import { type Session, useSession } from './session';
import { useToast } from './toast';
import { useLoad } from './use-load';

/** What the family pages show about one student, from the endpoints open to families. */
export function useFamilyData(sid: string, days = 14) {
  const { call } = useSession();
  return useLoad(() => loadFamily(call, sid, days), [call, sid, days]);
}

async function loadFamily(call: Session['call'], sid: string, days: number) {
  const today = todayIso();
  const overview = await call(`/students/${sid}/overview`, { schema: StudentOverviewSchema });
  const c = overview.classGroupId;
  const [agenda, timetable, slotTimes] = await Promise.all([
    c
      ? call(`/classes/${c}/agenda?from=${addDays(today, -1)}&to=${addDays(today, days)}`, {
          schema: AgendaSchema,
        }).catch(() => null)
      : null,
    c
      ? call(`/classes/${c}/timetable?on=${today}`, { schema: ClassTimetableSchema }).catch(
          () => null,
        )
      : null,
    call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }).catch(() => []),
  ]);
  return { overview, agenda, timetable, bells: bellSchedule(slotTimes) };
}

export type FamilyData = Awaited<ReturnType<typeof loadFamily>>;

export const REASONS = ['Salute', 'Motivi di famiglia', 'Trasporti', 'Altro'];

/**
 * Justifies an absence, late entry or exit: the signature is the person's SPID or CIE access.
 * `motives`: the dedicated motives the API offers for the student (PLAN-8: sporting ones, from
 * `GET students/:id/justification-motives`); none by default.
 */
export function JustifyForm({
  event,
  onDone,
  motives = [],
}: {
  event: AttendanceEvent;
  onDone: () => void;
  motives?: readonly string[];
}) {
  const { call } = useSession();
  const toast = useToast();
  const [reason, setReason] = useState(REASONS[0] ?? '');
  const labelOf = (m: string) => JUSTIFICATION_MOTIVE_LABELS[m] ?? m;
  const reasons = [...motives.map(labelOf), ...REASONS];
  // «Giustifica» goes away when the form opens: focus moves to the first motive (A11Y-7).
  const choices = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    choices.current?.querySelector('button')?.focus();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const note = String(new FormData(e.currentTarget).get('note') ?? '').trim();
    const text = note ? `${reason}: ${note}` : reason;
    const motive = motives.find((m) => labelOf(m) === reason);
    if (
      await toast.run(
        () =>
          call('/justifications', {
            method: 'POST',
            body: { attendanceEventId: event.id, reason: text, ...(motive ? { motive } : {}) },
          }),
        'Giustificazione inviata: la scuola la vede subito',
      )
    )
      onDone();
  }
  return (
    <form className="form" onSubmit={submit} style={{ marginTop: 10 }}>
      <fieldset ref={choices} className="chooser" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">Motivo</legend>
        {reasons.map((r) => (
          <button
            key={r}
            type="button"
            className={`btn small ${reason === r ? '' : 'line'}`}
            aria-pressed={reason === r}
            onClick={() => setReason(r)}
          >
            {r}
          </button>
        ))}
      </fieldset>
      <label className="field">
        Dettagli (facoltativi)
        <input name="note" maxLength={900} />
      </label>
      <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
        Giustifica
      </button>
      <p className="label">Firmi con il tuo accesso SPID o CIE: non serve il libretto.</p>
    </form>
  );
}

/**
 * What was just justified, where the form was: it takes focus when it appears, so whoever sent
 * the justification by keyboard or with a screen reader hears it went through (A11Y-7).
 */
export function JustifiedNote({ text }: { text: string }) {
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    note.current?.focus();
  }, []);
  return (
    <p ref={note} className="callout green" tabIndex={-1} style={{ marginTop: 10 }}>
      Giustificazione inviata: {text}. La scuola la vede subito.
    </p>
  );
}

export function describeEvent(a: AttendanceEvent): string {
  return `${capitalize(longDate(a.date))}: ${ATTENDANCE_LABELS[a.kind]?.toLowerCase()}${a.clockTime ? ` alle ${a.clockTime}` : ''}${a.minutes && a.kind !== 'absence' ? ` (${formatMinutes(a.minutes)})` : ''}`;
}
