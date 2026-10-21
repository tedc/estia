'use client';

import {
  BookableMeetingSlotSchema,
  CommunicationSchema,
  StudentLessonSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { describeEvent, JustifyForm, useFamilyData } from '@/components/family';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, GradeChip, Loading, Meter } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  ASSESSMENT_KIND_LABELS,
  addDays,
  capitalize,
  clockOf,
  formatMinutes,
  GRADE_KIND_LABELS,
  longDate,
  shortDate,
  todayIso,
  weekdayOf,
} from '@/lib/format';

/**
 * Today for a family (or the student): what to sign first, then the day at school, new grades,
 * tests and homework coming, meetings. Phone first.
 */
export default function FamilyTodayPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, myStudents, can } = useSession();
  const toast = useToast();
  const me = myStudents.find((s) => s.id === sid);
  const isSelf = me?.relation === 'self';
  const today = todayIso();
  const [justifying, setJustifying] = useState<string | null>(null);
  const { data, error, reload } = useFamilyData(sid);
  const extra = useLoad(async () => {
    const [communications, meetings, done] = await Promise.all([
      call('/me/communications', { schema: z.array(CommunicationSchema) }),
      can.guardian && !isSelf
        ? call(`/students/${sid}/meeting-slots`, {
            schema: z.array(BookableMeetingSlotSchema),
          }).catch(() => [])
        : Promise.resolve([]),
      // What was done in class today, topic by topic.
      call(`/students/${sid}/lessons?from=${today}&to=${today}`, {
        schema: z.array(StudentLessonSchema),
      }).catch(() => []),
    ]);
    return { communications, meetings, done };
  }, [call, sid, can.guardian, isSelf, today]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || !me) return <Loading />;
  const o = data.overview;
  const toJustify = o.attendance.filter(
    (a) => !a.cancellation && a.requiresJustification && !a.justified,
  );
  const todayEvents = o.attendance.filter((a) => !a.cancellation && a.date === today);
  const unread = (extra.data?.communications ?? []).filter((c) => !c.readAt && !c.cancellation);
  const recent = o.grades
    .filter((g) => !g.cancellation && g.date >= addDays(today, -7))
    .sort((a, b) => b.date.localeCompare(a.date));
  const tests = (data.agenda?.assessments ?? []).filter((a) => !a.cancellation && a.date >= today);
  const homework = (data.agenda?.assignments ?? []).filter((a) => a.dueOn >= today).slice(0, 6);
  const lessons = (data.timetable?.entries ?? [])
    .filter((e) => e.weekday === weekdayOf(today))
    .sort((a, b) => a.slot - b.slot);
  const booked = (extra.data?.meetings ?? []).filter((m) => m.myBookingId);
  const subject = (id: string) =>
    o.averages.find((a) => a.subjectId === id)?.subjectName ??
    data.timetable?.entries.find((e) => e.subjectId === id)?.subjectName ??
    'Materia';
  const v = o.validity;
  const overall = o.averages.filter((a) => a.average !== null);
  // The school's pass mark, from the API (6 unless the collegio decided otherwise).
  const passMark = o.passMark ?? 6;

  async function acknowledge(id: string) {
    if (
      await toast.run(
        () => call(`/communications/${id}/read`, { method: 'POST', body: {} }),
        'Presa visione registrata',
      )
    )
      void extra.reload();
  }

  return (
    <>
      <p className="crumbs">
        {capitalize(longDate(today))}
        {me.className ? ` · ${me.className}` : ''}
      </p>
      <h1 className="title" style={{ marginTop: 4 }}>
        {isSelf ? `Ciao ${me.givenName}` : me.givenName}
        {todayEvents.length > 0 ? (
          <span className="tag amber" style={{ marginLeft: 10, verticalAlign: 'middle' }}>
            {todayEvents.map((a) => describeEvent(a).split(': ')[1]).join(', ')} oggi
          </span>
        ) : null}
      </h1>

      <div className="stats" style={{ marginTop: 14 }}>
        <div className="stat">
          <div className="label">Materie sotto il {String(passMark).replace('.', ',')}</div>
          <div
            className={`value${overall.some((a) => (a.average ?? 10) < passMark) ? ' red-text' : ''}`}
          >
            {overall.filter((a) => (a.average ?? 10) < passMark).length}
            <small> su {overall.length}</small>
          </div>
        </div>
        <div className="stat">
          <div className="label">Assenze</div>
          <div
            className={`value${v.status === 'over_limit' ? ' red-text' : v.status === 'at_risk' ? ' amber-text' : ''}`}
          >
            {formatMinutes(v.countedAbsentMinutes)}
            {v.allowedAbsentMinutes ? (
              <small> su {formatMinutes(v.allowedAbsentMinutes)}</small>
            ) : null}
          </div>
        </div>
      </div>

      {toJustify.length + unread.length > 0 ? (
        <section aria-labelledby="sign" style={{ marginTop: 20 }}>
          <h2 id="sign" className="label" style={{ fontWeight: 600, marginBottom: 8 }}>
            {toJustify.length + unread.length === 1
              ? 'Una cosa da firmare'
              : `${toJustify.length + unread.length} cose da firmare`}
          </h2>
          {toJustify.map((a) => (
            <div key={a.id} className="card alert">
              <strong>{describeEvent(a)}</strong>
              <div className="label" style={{ color: 'inherit' }}>
                Da giustificare
                {v.remainingMinutes !== null
                  ? `. Restano ${formatMinutes(v.remainingMinutes)} di assenze consentite.`
                  : '.'}
              </div>
              {justifying === a.id ? (
                <JustifyForm
                  event={a}
                  onDone={() => {
                    setJustifying(null);
                    void reload();
                  }}
                />
              ) : (me.mayJustify ?? true) ? (
                <button
                  type="button"
                  className="btn small"
                  style={{ marginTop: 8 }}
                  onClick={() => setJustifying(a.id)}
                >
                  Giustifica
                </button>
              ) : (
                <p className="label" style={{ color: 'inherit', marginTop: 6 }}>
                  {isSelf
                    ? 'Fino ai 18 anni giustifica un genitore.'
                    : 'Per questo studente la giustificazione non spetta a te.'}
                </p>
              )}
            </div>
          ))}
          {unread.map((c) => (
            <div key={c.id} className="card">
              <strong>
                <Link href={`/comunicazioni/${c.id}`} style={{ color: 'inherit' }}>
                  {c.title}
                </Link>
              </strong>
              <div className="label">{c.authorName}</div>
              <p
                style={{
                  marginTop: 6,
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {c.body}
              </p>
              <button
                type="button"
                className="btn small accent"
                style={{ marginTop: 8 }}
                onClick={() => void acknowledge(c.id)}
              >
                Confermo la presa visione
              </button>
            </div>
          ))}
        </section>
      ) : (
        <p className="card" style={{ marginTop: 20 }}>
          Niente da firmare. {isSelf ? 'Sei' : `${me.givenName} è`} in pari con giustificazioni e
          comunicazioni.
        </p>
      )}

      <div className="cols">
        <Block title="Le lezioni di oggi">
          {lessons.length === 0 ? (
            <p className="empty">Nessuna lezione in orario oggi.</p>
          ) : (
            <ol className="plain todo-list">
              {lessons.map((e) => (
                <li key={e.id} className="todo">
                  <span className="num label" style={{ width: 44 }}>
                    {data.bells[e.slot - 1]?.startsAt}
                  </span>
                  <div className="what">
                    {e.subjectName}
                    <small>
                      {e.teacherName}
                      {(() => {
                        const done = extra.data?.done.find(
                          (l) => l.slot === e.slot && l.subjectId === e.subjectId,
                        );
                        return done?.topic ? ` · ${done.topic}` : '';
                      })()}
                    </small>
                  </div>
                  {tests.some((t) => t.date === today && t.subjectId === e.subjectId) ? (
                    <span className="tag ink">Verifica</span>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </Block>
        <Block title="Nuovi voti" hint="Ultimi 7 giorni">
          {recent.length === 0 ? (
            <p className="empty">Nessun voto nuovo.</p>
          ) : (
            <ul className="plain todo-list">
              {recent.map((g) => (
                <li key={g.id} className="todo">
                  <GradeChip written={g.written} value={g.value} />
                  <div className="what">
                    {subject(g.subjectId)}
                    <small>
                      {shortDate(g.date)}, {GRADE_KIND_LABELS[g.kind]?.toLowerCase()}
                      {g.comment ? `: ${g.comment}` : ''}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>
      <div className="cols">
        <Block
          title="Verifiche in arrivo"
          action={
            <Link className="btn small ghost" href={`/famiglia/${sid}/agenda`}>
              Agenda
            </Link>
          }
        >
          {tests.length === 0 ? (
            <p className="empty">Nessuna verifica nelle prossime due settimane.</p>
          ) : (
            <ul className="plain todo-list">
              {tests.map((t) => (
                <li key={t.id} className="todo">
                  <strong className="num" style={{ width: 76 }}>
                    {shortDate(t.date)}
                  </strong>
                  <div className="what">
                    {subject(t.subjectId)}, {ASSESSMENT_KIND_LABELS[t.kind]?.toLowerCase()}
                    {t.description ? <small>{t.description}</small> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>
        <Block title="Compiti">
          {homework.length === 0 ? (
            <p className="empty">Nessun compito in scadenza.</p>
          ) : (
            <ul className="plain todo-list">
              {homework.map((h) => (
                <li key={h.id} className="todo">
                  <strong className="num" style={{ width: 76 }}>
                    {shortDate(h.dueOn)}
                  </strong>
                  <div className="what">
                    {subject(h.subjectId)}
                    <small>{h.text}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>
      </div>
      {can.guardian && !isSelf ? (
        <Block
          title="Colloqui prenotati"
          action={
            <Link className="btn small ghost" href={`/famiglia/${sid}/colloqui`}>
              Prenota
            </Link>
          }
        >
          {booked.length === 0 ? (
            <p className="empty">Nessun colloquio prenotato.</p>
          ) : (
            <ul className="plain todo-list">
              {booked.map((m) => (
                <li key={m.id} className="todo">
                  <div className="what">
                    {m.teacherName}, {m.subjectNames.join(', ')}
                    <small>
                      {capitalize(longDate(m.startsAt.slice(0, 10)))} alle {clockOf(m.startsAt)}
                      {m.location ? `, ${m.location}` : ''}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>
      ) : null}
      {v.allowedAbsentMinutes ? (
        <Block title="Assenze rispetto al limite">
          <Meter
            ratio={v.countedAbsentMinutes / v.allowedAbsentMinutes}
            tone={v.status === 'over_limit' ? 'red' : v.status === 'at_risk' ? 'amber' : undefined}
          />
          <p className="label" style={{ marginTop: 6 }}>
            {formatMinutes(v.countedAbsentMinutes)} su {formatMinutes(v.allowedAbsentMinutes)}{' '}
            consentite per la validità dell’anno.
          </p>
        </Block>
      ) : null}
    </>
  );
}
