'use client';

import { SignatureIcon } from '@phosphor-icons/react';
import {
  AgendaSchema,
  AttendanceEventSchema,
  ClassTimetableSchema,
  EnrollmentSchema,
  type Lesson,
  LessonSchema,
  type PendingJustification,
  SlotTimeSchema,
  SubstitutionSchema,
  TeacherMeetingSlotSchema,
  TodayResponseSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import { Checkbox } from '@/components/fields';
import { MySubstitutions } from '@/components/my-substitutions';
import { type Command, useCommands } from '@/components/palette';
import { useSession } from '@/components/session';
import { type HourToSign, SignDialog } from '@/components/sign-dialog';
import { useToast } from '@/components/toast';
import { Block, Dots, Empty, ErrorNote, Icon, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ASSESSMENT_KIND_LABELS,
  ATTENDANCE_LABELS,
  addDays,
  capitalize,
  clockOf,
  formatAverage,
  formatDate,
  JUSTIFICATION_MOTIVE_LABELS,
  longDate,
  minutesOfClock,
  nowClock,
  ordinal,
  shortDate,
  todayIso,
  weekdayOf,
} from '@/lib/format';
import { bellSchedule, type SlotClock } from '@/lib/slots';

const HEAT_DAYS = 30;

interface MyHour {
  slot: number;
  classGroupId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  lesson: Lesson | null;
  substitution: { id: string; absentTeacherId: string; askSignature: boolean } | null;
}

/** The teacher's cockpit: the day as a timeline, what to fix, how the classes are doing. */
export default function TodayPage() {
  const session = useSession();
  const { call, can, me, myClasses, personName, subjectName, className } = session;
  // Only the coordinator or the presidenza recognise a derogation; the API checks it again.
  const decidesDerogations = can.coordinator || can.presidenza;
  const toast = useToast();
  const today = todayIso();
  const [now, setNow] = useState(nowClock());
  const [signing, setSigning] = useState<HourToSign | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(nowClock()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { data, error, reload } = useLoad(async () => {
    const heatFrom = addDays(today, -42);
    const [todo, substitutions, slotTimes, meetings, classes] = await Promise.all([
      call('/me/today', { schema: TodayResponseSchema }),
      call(`/me/substitutions?from=${today}&to=${today}`, { schema: z.array(SubstitutionSchema) }),
      call(`/slot-times?on=${today}`, { schema: z.array(SlotTimeSchema) }),
      call(`/me/meeting-slots?from=${today}&to=${addDays(today, 7)}`, {
        schema: z.array(TeacherMeetingSlotSchema),
      }),
      Promise.all(
        myClasses.map(async (c) => {
          const [timetable, lessons, attendance, enrollments, agenda] = await Promise.all([
            call(`/classes/${c.id}/timetable?on=${today}`, { schema: ClassTimetableSchema }),
            call(`/classes/${c.id}/lessons?from=${today}&to=${today}`, {
              schema: z.array(LessonSchema),
            }),
            call(`/classes/${c.id}/attendance?from=${heatFrom}&to=${today}`, {
              schema: z.array(AttendanceEventSchema),
            }),
            call(`/classes/${c.id}/enrollments?date=${today}`, {
              schema: z.array(EnrollmentSchema),
            }),
            call(`/classes/${c.id}/agenda?from=${today}&to=${addDays(today, 7)}`, {
              schema: AgendaSchema,
            }),
          ]);
          return { cls: c, timetable, lessons, attendance, enrollments, agenda };
        }),
      ),
    ]);
    // A substitution may be in a class the teacher does not teach: read its register too.
    const extra = await Promise.all(
      [...new Set(substitutions.map((s) => s.classGroupId))]
        .filter((id) => !classes.some((c) => c.cls.id === id))
        .map((id) =>
          call(`/classes/${id}/lessons?from=${today}&to=${today}`, {
            schema: z.array(LessonSchema),
          }).catch(() => [] as Lesson[]),
        ),
    );
    return { todo, substitutions, slotTimes, meetings, classes, extraLessons: extra.flat() };
  }, [call, myClasses, today]);

  const view = useMemo(() => {
    if (!data) return null;
    const wd = weekdayOf(today);
    const lessons = [...data.classes.flatMap((c) => c.lessons), ...data.extraLessons].filter(
      (l) => !l.cancellation,
    );
    const lessonAt = (classGroupId: string, slot: number) =>
      lessons.find((l) => l.classGroupId === classGroupId && l.slot === slot) ?? null;
    const hours: MyHour[] = [];
    for (const c of data.classes)
      for (const e of c.timetable.entries)
        if (e.teacherId === me.user.id && e.weekday === wd)
          hours.push({
            slot: e.slot,
            classGroupId: c.cls.id,
            className: c.cls.name,
            subjectId: e.subjectId,
            subjectName: e.subjectName,
            lesson: lessonAt(c.cls.id, e.slot),
            substitution: null,
          });
    for (const s of data.substitutions.filter((x) => !x.cancellation))
      hours.push({
        slot: s.slot,
        classGroupId: s.classGroupId,
        className: className(s.classGroupId),
        subjectId: s.subjectId,
        subjectName: subjectName(s.subjectId),
        lesson: lessonAt(s.classGroupId, s.slot),
        substitution: {
          id: s.id,
          absentTeacherId: s.absentTeacherId,
          askSignature: s.progress.askLessonSignature,
        },
      });
    hours.sort((a, b) => a.slot - b.slot);
    const bells = bellSchedule(data.slotTimes);
    const signedByMe = (h: MyHour) => Boolean(h.lesson?.signedBy.includes(me.user.id));
    // Where the school takes the signature only on paper, or it is already marked signed on the
    // sheet, the register does not ask it (SUB-7); the hour can still be signed from its row.
    const subsToSign = hours.filter((h) => h.substitution?.askSignature && !signedByMe(h));
    return { hours, bells, signedByMe, subsToSign };
  }, [data, me.user.id, today, className, subjectName]);

  const accept = useCallback(
    async (ids: string[], countsAsDerogation = false) => {
      const ok = await toast.run(
        async () => {
          for (const id of ids)
            await call(`/justifications/${id}/accept`, {
              method: 'POST',
              body: { countsAsDerogation },
            });
        },
        ids.length === 1
          ? countsAsDerogation
            ? 'Giustificazione accettata in deroga'
            : 'Giustificazione accettata'
          : `${ids.length} giustificazioni accettate`,
      );
      if (ok) void reload();
    },
    [call, toast, reload],
  );

  const commands = useMemo<Command[]>(() => {
    if (!data || !view) return [];
    const list: Command[] = data.todo.unsignedHours
      .filter((h) => h.slot !== null)
      .map((h) => ({
        id: `sign-${h.classGroupId}-${h.slot}`,
        label: `Firma la ${ordinal(h.slot ?? 0)} ora in ${h.className}`,
        group: 'Oggi',
        keywords: h.subjectName,
        run: () =>
          setSigning({
            classGroupId: h.classGroupId,
            className: h.className,
            subjectId: h.subjectId,
            subjectName: h.subjectName,
            date: today,
            slot: h.slot ?? 1,
          }),
      }));
    for (const j of data.todo.pendingJustifications)
      list.push({
        id: `acc-${j.justificationId}`,
        label: `Accetta la giustificazione di ${j.familyName} ${j.givenName}`,
        group: 'Oggi',
        run: () => void accept([j.justificationId]),
      });
    return list;
  }, [data, view, today, accept]);
  useCommands(commands);

  async function addSignature(lessonId: string) {
    if (
      await toast.run(
        () => call(`/lessons/${lessonId}/sign`, { method: 'POST', body: {} }),
        'Firma aggiunta',
      )
    )
      void reload();
  }

  const firstName = me.user.displayName
    .replace(/^(Prof\.(ssa)?|Dott\.(ssa)?)\s+/, '')
    .split(' ')[0];
  const head = (
    <PageHead
      crumbs={capitalize(longDate(today))}
      title={`${greeting(now)}, ${firstName}.`}
      docTitle="Oggi"
      aside={
        data && view ? (
          <div className="stats">
            <Stat
              label="Firmate"
              value={view.hours.filter(view.signedByMe).length}
              of={view.hours.length}
            />
            <Stat
              label="Da sistemare"
              value={
                data.todo.unsignedHours.length +
                data.todo.pendingJustifications.length +
                view.subsToSign.filter((h) => !h.lesson).length
              }
              tone="amber"
            />
            <Stat label="A rischio" value={data.todo.studentsAtRisk.length} tone="red" />
          </div>
        ) : null
      }
    />
  );

  if (error)
    return (
      <>
        {head}
        <ErrorNote error={error} retry={reload} />
      </>
    );
  if (!data || !view)
    return (
      <>
        {head}
        <Loading text="Preparo la tua giornata…" />
      </>
    );
  if (myClasses.length === 0 && view.hours.length === 0)
    return (
      <>
        {head}
        <MySubstitutions />
        <Empty title="Non hai ancora classi assegnate.">
          La segreteria assegna le cattedre in «Classi e cattedre»: quando lo fa, qui trovi la tua
          giornata, le ore da firmare e le classi.
        </Empty>
      </>
    );

  const unsignedNoTimetable = data.todo.unsignedHours.filter((h) => h.slot === null);
  const hourToSign = (h: MyHour): HourToSign => ({
    classGroupId: h.classGroupId,
    className: h.className,
    subjectId: h.subjectId,
    subjectName: h.subjectName,
    date: today,
    slot: h.slot,
    ...(h.substitution ? { substituteFor: personName(h.substitution.absentTeacherId) } : {}),
  });

  return (
    <>
      {head}
      <MySubstitutions />
      <section aria-label="La tua giornata" style={{ marginTop: 20 }}>
        {view.hours.length === 0 ? (
          <p className="callout plain">
            Oggi non hai ore nell’orario. Se l’orario non è ancora caricato, firma dalle classi a
            sinistra.
          </p>
        ) : (
          <DayTimeline
            hours={view.hours}
            bells={view.bells}
            now={now}
            signedByMe={view.signedByMe}
          />
        )}
      </section>

      <div className="cols">
        <Block
          title="Da sistemare"
          hint={
            <>
              Con un clic, o con <span className="kbd">⌘</span> <span className="kbd">K</span>
            </>
          }
          className="wide"
        >
          <ul className="plain todo-list">
            {view.subsToSign.map((h) => (
              <li className="todo" key={`sub-${h.substitution?.id}`}>
                <span className="kind accent">
                  <Icon name="swap" />
                </span>
                <div className="what">
                  Supplenza: {ordinal(h.slot)} ora in {h.className}
                  <small>
                    {h.subjectName}, per {personName(h.substitution?.absentTeacherId ?? '')}
                    {h.lesson ? `. Già firmata da un collega: aggiungi la tua firma.` : '.'}
                  </small>
                </div>
                {h.lesson ? (
                  <button
                    type="button"
                    className="btn small accent"
                    onClick={() => void addSignature(h.lesson?.id ?? '')}
                  >
                    Aggiungi la firma
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn small accent"
                    onClick={() => setSigning(hourToSign(h))}
                  >
                    Firma la supplenza
                  </button>
                )}
              </li>
            ))}
            {data.todo.unsignedHours
              .filter((h) => h.slot !== null)
              .map((h) => (
                <li className="todo" key={`u-${h.classGroupId}-${h.slot}-${h.subjectId}`}>
                  <span className="kind amber">
                    <Icon name="pen" />
                  </span>
                  <div className="what">
                    Firma la {ordinal(h.slot ?? 0)} ora in {h.className}
                    <small>
                      {h.subjectName}
                      {view.bells[(h.slot ?? 1) - 1]
                        ? `, ${view.bells[(h.slot ?? 1) - 1]?.startsAt}–${view.bells[(h.slot ?? 1) - 1]?.endsAt}`
                        : ''}
                    </small>
                  </div>
                  <div className="actions">
                    <Link
                      className="btn small ghost"
                      href={`/classi/${h.classGroupId}?ora=${h.slot}`}
                    >
                      Apri il registro
                    </Link>
                    <button
                      type="button"
                      className="btn small accent"
                      onClick={() =>
                        setSigning({
                          classGroupId: h.classGroupId,
                          className: h.className,
                          subjectId: h.subjectId,
                          subjectName: h.subjectName,
                          date: today,
                          slot: h.slot ?? 1,
                        })
                      }
                    >
                      <SignatureIcon size={15} weight="bold" aria-hidden="true" />
                      Firma
                    </button>
                  </div>
                </li>
              ))}
            {unsignedNoTimetable.map((h) => (
              <li className="todo" key={`n-${h.classGroupId}-${h.subjectId}`}>
                <span className="kind amber">
                  <Icon name="pen" />
                </span>
                <div className="what">
                  Nessuna lezione di {h.subjectName} firmata oggi in {h.className}
                  <small>
                    La classe non ha l’orario: se oggi avevi lezione, firmala dal registro.
                  </small>
                </div>
                <Link className="btn small line" href={`/classi/${h.classGroupId}`}>
                  Apri il registro
                </Link>
              </li>
            ))}
            {decidesDerogations
              ? data.todo.pendingJustifications.map((j) => (
                  <DerogationItem
                    key={`j-${j.justificationId}`}
                    j={j}
                    className={className(j.classGroupId)}
                    onAccept={(derogation) => void accept([j.justificationId], derogation)}
                  />
                ))
              : null}
            {!decidesDerogations && data.todo.pendingJustifications.length > 0 ? (
              <li className="todo">
                <span className="kind accent">
                  <Icon name="check" />
                </span>
                <div className="what">
                  {data.todo.pendingJustifications.length === 1
                    ? 'Una giustificazione da accettare'
                    : `${data.todo.pendingJustifications.length} giustificazioni da accettare`}
                  <small>
                    {data.todo.pendingJustifications
                      .map(
                        (j) =>
                          `${j.givenName} ${j.familyName} (${ATTENDANCE_LABELS[j.eventKind]?.toLowerCase()} del ${formatDate(j.eventDate)}: «${j.reason}»)`,
                      )
                      .join('; ')}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn small line"
                  onClick={() =>
                    void accept(data.todo.pendingJustifications.map((j) => j.justificationId))
                  }
                >
                  {data.todo.pendingJustifications.length === 1 ? 'Accetta' : 'Accetta tutte'}
                </button>
              </li>
            ) : null}
            {data.todo.studentsAtRisk.map((s) => (
              <li className="todo" key={`r-${s.studentId}`}>
                <span className="kind red">
                  <Icon name="trend" />
                </span>
                <div className="what">
                  <Link href={`/studenti/${s.studentId}`} style={{ color: 'inherit' }}>
                    {s.givenName} {s.familyName}
                  </Link>{' '}
                  <span className="label">{className(s.classGroupId)}</span>
                  <small>
                    {s.reasons
                      .map((r) =>
                        r.kind === 'attendance'
                          ? r.status === 'over_limit'
                            ? 'ha superato il limite di assenze per la validità dell’anno'
                            : 'è vicino al limite di assenze per la validità dell’anno'
                          : `media ${formatAverage(r.average)} in ${r.subjectName}`,
                      )
                      .join('; ')}
                  </small>
                </div>
                {s.reasons.some((r) => r.kind === 'low_average') ? (
                  <Dots
                    values={s.reasons.flatMap((r) => (r.kind === 'low_average' ? [r.average] : []))}
                    width={110}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {view.subsToSign.length +
            data.todo.unsignedHours.length +
            data.todo.pendingJustifications.length +
            data.todo.studentsAtRisk.length ===
          0 ? (
            <Empty title="Tutto in ordine.">
              Le ore sono firmate e non ci sono giustificazioni in attesa.
            </Empty>
          ) : null}

          <UpcomingAssessments
            items={data.classes.flatMap((c) =>
              c.agenda.assessments
                .filter((a) => !a.cancellation)
                .map((a) => ({ ...a, className: c.cls.name })),
            )}
          />
        </Block>

        <div>
          <Block title="Le tue classi" hint={`Assenze degli ultimi ${HEAT_DAYS} giorni di scuola`}>
            <div className="health">
              {data.classes.map((c) => (
                <ClassCard
                  key={c.cls.id}
                  {...c}
                  today={today}
                  unsigned={
                    data.todo.unsignedHours.filter((h) => h.classGroupId === c.cls.id).length
                  }
                />
              ))}
            </div>
          </Block>
          <Block
            title="Colloqui"
            hint="Prossimi 7 giorni"
            action={
              <Link className="btn small ghost" href="/colloqui">
                Gestisci
              </Link>
            }
          >
            {data.meetings.filter((m) => !m.cancellation).length === 0 ? (
              <Empty title="Nessun ricevimento in calendario.">
                Pubblica i tuoi orari in «Colloqui»: le famiglie prenotano da sole.
              </Empty>
            ) : (
              <ul className="plain todo-list">
                {data.meetings
                  .filter((m) => !m.cancellation)
                  .slice(0, 6)
                  .map((m) => {
                    const booked = m.bookings.filter((b) => !b.cancellation);
                    return (
                      <li key={m.id} className="todo">
                        <div className="what">
                          {shortDate(m.startsAt.slice(0, 10))} alle {clockOf(m.startsAt)}
                          <small>
                            {booked.length > 0
                              ? booked
                                  .map((b) => `${b.guardianName} per ${b.studentName}`)
                                  .join(', ')
                              : 'Libero'}
                          </small>
                        </div>
                        <span className={`tag${booked.length >= m.capacity ? ' accent' : ''}`}>
                          {booked.length} / {m.capacity}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            )}
          </Block>
        </div>
      </div>

      {signing ? (
        <SignDialog
          hour={signing}
          onClose={() => setSigning(null)}
          onSigned={() => void reload()}
        />
      ) : null}
    </>
  );
}

function greeting(clock: string): string {
  const m = minutesOfClock(clock);
  if (m < 13 * 60) return 'Buongiorno';
  if (m < 18 * 60) return 'Buon pomeriggio';
  return 'Buonasera';
}

/** The school day on a time axis: my hours with their state and a red line at now. */
function DayTimeline({
  hours,
  bells,
  now,
  signedByMe,
}: {
  hours: MyHour[];
  bells: SlotClock[];
  now: string;
  signedByMe: (h: MyHour) => boolean;
}) {
  const used = bells.filter((b) => b.slot <= Math.max(...hours.map((h) => h.slot), 5));
  const start = Math.floor(minutesOfClock(used[0]?.startsAt ?? '08:00') / 60) * 60;
  const end = Math.ceil(minutesOfClock(used[used.length - 1]?.endsAt ?? '14:00') / 60) * 60;
  const span = Math.max(60, end - start);
  const pos = (clock: string) => ((minutesOfClock(clock) - start) / span) * 100;
  const nowPos = pos(now);
  const ticks = Array.from({ length: span / 60 + 1 }, (_, i) => start + i * 60);
  const state = (h: MyHour) => {
    const bell = bells[h.slot - 1];
    const n = minutesOfClock(now);
    const done = signedByMe(h);
    if (bell && n >= minutesOfClock(bell.startsAt) && n < minutesOfClock(bell.endsAt))
      return done ? { cls: 'done', label: 'Firmata' } : { cls: 'now', label: 'Adesso' };
    if (done) return { cls: 'done', label: 'Firmata' };
    if (bell && n >= minutesOfClock(bell.endsAt)) return { cls: 'todo', label: 'Da firmare' };
    return { cls: 'later', label: 'Più tardi' };
  };
  return (
    <>
      <div className="timeline">
        <div className="axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ left: `${((t - start) / span) * 100}%` }}>
              {Math.floor(t / 60)}:00
            </span>
          ))}
        </div>
        <ol className="plain track">
          {hours.map((h) => {
            const bell = bells[h.slot - 1];
            if (!bell) return null;
            const s = state(h);
            return (
              <li key={`${h.slot}-${h.classGroupId}`}>
                <Link
                  href={`/classi/${h.classGroupId}?ora=${h.slot}`}
                  className={`lesson l-${s.cls}${h.substitution ? ' sub' : ''}`}
                  style={{
                    left: `calc(${pos(bell.startsAt)}% + 3px)`,
                    width: `calc(${pos(bell.endsAt) - pos(bell.startsAt)}% - 6px)`,
                  }}
                >
                  <span className="num">{bell.startsAt}</span>
                  <b>{h.className}</b>
                  <span className="what">
                    {h.lesson?.topic ||
                      (h.substitution ? `Supplenza, ${h.subjectName}` : h.subjectName)}
                  </span>
                  <span className="s">
                    <span className="dot" />
                    {s.label}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        {nowPos > 0 && nowPos < 100 ? (
          <div className="nowline" style={{ left: `${nowPos}%` }} aria-hidden="true">
            <span>{now}</span>
          </div>
        ) : null}
      </div>
      <ol className="plain daylist">
        {hours.map((h) => {
          const s = state(h);
          return (
            <li key={`${h.slot}-${h.classGroupId}`}>
              <Link href={`/classi/${h.classGroupId}?ora=${h.slot}`} className={`l-${s.cls}`}>
                <span className="num">
                  <strong>{ordinal(h.slot)}</strong>
                  <br />
                  <span className="label">{bells[h.slot - 1]?.startsAt}</span>
                </span>
                <span>
                  <strong>{h.className}</strong> <span className="label">{h.subjectName}</span>
                  <br />
                  <span className="label">
                    {h.lesson?.topic || (h.substitution ? 'Supplenza' : '')}
                  </span>
                </span>
                <span
                  className={`tag${s.cls === 'done' ? ' green' : s.cls === 'todo' ? ' amber' : s.cls === 'now' ? ' accent' : ''}`}
                >
                  {s.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function ClassCard({
  cls,
  attendance,
  enrollments,
  today,
  unsigned,
}: {
  cls: { id: string; name: string };
  attendance: z.infer<typeof AttendanceEventSchema>[];
  enrollments: z.infer<typeof EnrollmentSchema>[];
  today: string;
  unsigned: number;
}) {
  const live = attendance.filter((a) => !a.cancellation);
  const absentToday = new Set(
    live.filter((a) => a.date === today && a.kind === 'absence').map((a) => a.studentId),
  ).size;
  const days: string[] = [];
  for (let d = today; days.length < HEAT_DAYS; d = addDays(d, -1))
    if (weekdayOf(d) <= 5) days.unshift(d);
  const size = Math.max(1, enrollments.length);
  return (
    <Link href={`/classi/${cls.id}`}>
      <span className="n">{cls.name}</span>
      <span className="label" style={{ textAlign: 'right' }}>
        {enrollments.length - absentToday} presenti su {enrollments.length}
        <br />
        {unsigned > 0 ? (
          <span className="amber-text">
            {unsigned === 1 ? '1 ora da firmare' : `${unsigned} ore da firmare`}
          </span>
        ) : (
          'Ore firmate'
        )}
      </span>
      <span className="heat" aria-hidden="true" style={{ gridColumn: '1 / -1' }}>
        {days.map((d) => {
          const n = live.filter((a) => a.date === d).length;
          return (
            <i
              key={d}
              className={n > 0 ? 'a' : undefined}
              style={n > 0 ? { opacity: Math.min(1, 0.3 + (n / size) * 3) } : undefined}
              title={`${formatDate(d)}: ${n}`}
            />
          );
        })}
      </span>
    </Link>
  );
}

function UpcomingAssessments({
  items,
}: {
  items: {
    id: string;
    date: string;
    kind: string;
    subjectId: string;
    description: string;
    className: string;
    classGroupId: string;
  }[];
}) {
  const { subjectName } = useSession();
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div style={{ marginTop: 24 }}>
      <h3 className="label" style={{ fontWeight: 600 }}>
        Verifiche nei prossimi 7 giorni
      </h3>
      <ul className="plain todo-list">
        {sorted.map((a) => (
          <li key={a.id} className="todo">
            <span className="kind">
              <Icon name="calendar" />
            </span>
            <div className="what">
              {shortDate(a.date)}: {ASSESSMENT_KIND_LABELS[a.kind]} di {subjectName(a.subjectId)},{' '}
              {a.className}
              {a.description ? <small>{a.description}</small> : null}
            </div>
            <Link className="btn small ghost" href={`/classi/${a.classGroupId}/agenda`}>
              Agenda
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One justification for who may recognise a derogation (coordinator, presidenza): the absence
 * then does not count towards the limit for the validity of the year.
 */
function DerogationItem({
  j,
  className,
  onAccept,
}: {
  j: PendingJustification;
  className: string;
  onAccept: (derogation: boolean) => void;
}) {
  // The school may propose the derogation for a sporting motive (PLAN-8); the coordinator decides.
  const [derogation, setDerogation] = useState(j.suggestsDerogation);
  const name = `${j.givenName} ${j.familyName}`;
  const motive = j.motive ? (JUSTIFICATION_MOTIVE_LABELS[j.motive] ?? j.motive) : null;
  return (
    <li className="todo">
      <span className="kind accent">
        <Icon name="check" />
      </span>
      <div className="what">
        Giustificazione di {name} <span className="label">{className}</span>
        <small>
          {ATTENDANCE_LABELS[j.eventKind]} del {formatDate(j.eventDate)}: «{j.reason}»
          {motive ? (
            <>
              {' '}
              <span className="tag accent">{motive}</span>
            </>
          ) : null}
        </small>
      </div>
      <Checkbox checked={derogation} onChange={setDerogation}>
        Rientra nelle deroghe
        <span className="sr-only">{`: ${name}, ${formatDate(j.eventDate)}`}</span>
      </Checkbox>
      <button
        type="button"
        className="btn small line"
        aria-label={`Accetta la giustificazione di ${name} del ${formatDate(j.eventDate)}`}
        onClick={() => onAccept(derogation)}
      >
        Accetta
      </button>
    </li>
  );
}
